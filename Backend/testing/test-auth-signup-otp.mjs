import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import OTPVerification from "../models/OTPVerification.js";
import RefreshToken from "../models/RefreshToken.js";
import User from "../models/User.js";
import {
  loginUser,
  registerUser,
  resendUserRegistrationOtp,
  verifyUserEmail,
} from "../service/authService.js";

const USER_ID = "507f1f77bcf86cd799439011";

const query = (value) => ({
  select() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

test("signup OTP is hashed, resend is throttled, verification is single-use, and login sends no OTP", async (t) => {
  const envKeys = ["JWT_ACCESS_SECRET", "RESEND_API_KEY", "EMAIL_FROM"];
  const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    JWT_ACCESS_SECRET: "signup-otp-test-secret-with-at-least-32-bytes",
    RESEND_API_KEY: "re_signup_test",
    EMAIL_FROM: "onboarding@resend.dev",
  });
  t.after(() => {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  let user = null;
  let challenge = null;
  const messages = [];
  const idempotencyKeys = [];
  const refreshRecords = [];
  let userCreateCount = 0;
  let passwordMatches = true;
  t.mock.method(User, "findOne", () => query(user));
  t.mock.method(User, "findById", () => query(user));
  t.mock.method(User, "create", async (record) => {
    userCreateCount += 1;
    user = {
      ...record,
      _id: USER_ID,
      status: "active",
      isEmailVerified: false,
      async save() {},
    };
    return user;
  });
  t.mock.method(bcrypt, "hash", async () => "hashed-password");
  t.mock.method(bcrypt, "compare", async () => passwordMatches);
  t.mock.method(OTPVerification, "updateMany", async () => ({ modifiedCount: 0 }));
  t.mock.method(OTPVerification, "create", async (record) => {
    challenge = {
      ...record,
      attempts: 0,
      updatedAt: new Date(),
      verifiedAt: null,
      consumedAt: null,
      revokedAt: null,
    };
    return challenge;
  });
  t.mock.method(OTPVerification, "findOne", (filter) =>
    query(
      challenge &&
        (filter._id === undefined ||
          String(challenge._id) === String(filter._id)) &&
        (!filter.user || String(challenge.user) === String(filter.user)) &&
        challenge.purpose === filter.purpose &&
        (!("verifiedAt" in filter) || !challenge.verifiedAt) &&
        (!("consumedAt" in filter) || !challenge.consumedAt) &&
        (!("revokedAt" in filter) || !challenge.revokedAt) &&
        (!filter.expiresAt ||
          challenge.expiresAt > filter.expiresAt.$gt) &&
        (!filter.attempts ||
          challenge.attempts < filter.attempts.$lt) &&
        (!filter.updatedAt ||
          challenge.updatedAt > filter.updatedAt.$gt)
        ? challenge
        : null
    )
  );
  t.mock.method(OTPVerification, "findOneAndUpdate", async (filter, update) => {
    if (
      !challenge ||
      String(challenge._id) !== String(filter._id) ||
      challenge.attempts !== filter.attempts ||
      (filter.updatedAt &&
        challenge.updatedAt.getTime() !== filter.updatedAt.getTime())
    ) {
      return null;
    }
    if (update.$inc?.attempts) challenge.attempts += update.$inc.attempts;
    Object.assign(challenge, update.$set);
    return challenge;
  });
  t.mock.method(OTPVerification, "updateOne", async (_filter, update) => {
    Object.assign(challenge, update.$set);
    return { modifiedCount: 1 };
  });
  t.mock.method(RefreshToken, "create", async (record) => {
    refreshRecords.push(record);
    return { _id: `refresh-${refreshRecords.length}` };
  });
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    messages.push(JSON.parse(options.body));
    idempotencyKeys.push(options.headers.get("idempotency-key"));
    return new Response(JSON.stringify({ id: `signup-email-${messages.length}` }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  t.mock.method(console, "error", () => {});

  const signup = await registerUser({
    name: "Nishree Customer",
    email: "customer@example.test",
    password: "correct-password",
  });
  assert.equal(signup.otpRequired, true);
  assert.equal(user.isEmailVerified, false);
  assert.equal(challenge.purpose, "email_verification");
  assert.ok(challenge.expiresAt.getTime() - Date.now() <= 5 * 60 * 1000);
  assert.match(messages[0].text, /expires in 5 minutes/);
  assert.match(messages[0].html, /Valid for 5 minutes/);
  const firstCode = messages[0].text.match(/\b\d{6}\b/)[0];
  assert.notEqual(challenge.otpHash, firstCode);
  assert.ok(idempotencyKeys[0]);

  const retriedSignup = await registerUser({
    name: "Nishree Customer",
    email: "customer@example.test",
    password: "correct-password",
  });
  assert.equal(retriedSignup.resumed, true);
  assert.equal(retriedSignup.challengeId, signup.challengeId);
  assert.equal(userCreateCount, 1);
  assert.equal(messages.length, 1);

  passwordMatches = false;
  await assert.rejects(
    registerUser({
      name: "Nishree Customer",
      email: "customer@example.test",
      password: "different-password",
    }),
    { code: "ACCOUNT_CREDENTIALS_MISMATCH", statusCode: 409 }
  );
  passwordMatches = true;

  challenge.expiresAt = new Date(Date.now() - 1);
  await assert.rejects(
    verifyUserEmail({ challengeId: signup.challengeId, otp: firstCode }),
    { statusCode: 410, code: "OTP_EXPIRED" }
  );
  await assert.rejects(
    resendUserRegistrationOtp({
      challengeId: signup.challengeId,
      email: user.email,
      password: "correct-password",
    }),
    { statusCode: 429, code: "OTP_RESEND_COOLDOWN" }
  );
  challenge.updatedAt = new Date(Date.now() - 61_000);
  await resendUserRegistrationOtp({
    challengeId: signup.challengeId,
    email: user.email,
    password: "correct-password",
  });
  assert.equal(messages.length, 2);
  assert.notEqual(idempotencyKeys[1], idempotencyKeys[0]);
  const resentCode = messages[1].text.match(/\b\d{6}\b/)[0];
  assert.notEqual(challenge.otpHash, resentCode);

  const session = await verifyUserEmail({
    challengeId: signup.challengeId,
    otp: resentCode,
  });
  assert.equal(user.isEmailVerified, true);
  assert.equal(session.user.id, USER_ID);
  assert.equal(typeof session.accessToken, "string");
  assert.equal(jwt.decode(session.accessToken).emailVerified, true);
  assert.equal(refreshRecords.length, 1);
  await assert.rejects(
    verifyUserEmail({ challengeId: signup.challengeId, otp: resentCode }),
    { statusCode: 400 }
  );
  await assert.rejects(
    registerUser({
      name: "Nishree Customer",
      email: "customer@example.test",
      password: "correct-password",
    }),
    { code: "ACCOUNT_ALREADY_EXISTS", statusCode: 409 }
  );

  const userLogin = await loginUser({
    email: user.email,
    password: "correct-password",
  });
  assert.equal(typeof userLogin.accessToken, "string");
  assert.equal(userLogin.otpRequired, undefined);
  assert.equal(messages.length, 2);
  assert.equal(refreshRecords.length, 2);
});

test("signup retry recovers an account when OTP email delivery had an unknown outcome", async (t) => {
  const envKeys = ["JWT_ACCESS_SECRET", "RESEND_API_KEY", "EMAIL_FROM"];
  const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    JWT_ACCESS_SECRET: "signup-recovery-test-secret-with-at-least-32-bytes",
    RESEND_API_KEY: "re_signup_recovery_test",
    EMAIL_FROM: "onboarding@resend.dev",
  });
  t.after(() => {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  let user = null;
  let challenge = null;
  let userCreateCount = 0;
  let emailAttempts = 0;
  let passwordMatches = true;
  t.mock.method(User, "findOne", () => query(user));
  t.mock.method(User, "create", async (record) => {
    userCreateCount += 1;
    user = {
      ...record,
      _id: USER_ID,
      status: "active",
      isEmailVerified: false,
    };
    return user;
  });
  t.mock.method(bcrypt, "hash", async () => "hashed-password");
  t.mock.method(bcrypt, "compare", async () => passwordMatches);
  t.mock.method(OTPVerification, "updateMany", async (_filter, update) => {
    if (challenge) Object.assign(challenge, update.$set);
    return { modifiedCount: 0 };
  });
  t.mock.method(OTPVerification, "create", async (record) => {
    challenge = {
      ...record,
      attempts: 0,
      updatedAt: new Date(),
      verifiedAt: null,
      consumedAt: null,
      revokedAt: null,
    };
    return challenge;
  });
  t.mock.method(OTPVerification, "findOne", (filter) =>
    query(
      challenge &&
        (filter._id === undefined ||
          String(challenge._id) === String(filter._id)) &&
        (!filter.user || String(challenge.user) === String(filter.user)) &&
        challenge.purpose === filter.purpose &&
        (!("verifiedAt" in filter) || !challenge.verifiedAt) &&
        (!("consumedAt" in filter) || !challenge.consumedAt) &&
        (!("revokedAt" in filter) || !challenge.revokedAt) &&
        (!filter.expiresAt ||
          challenge.expiresAt > filter.expiresAt.$gt) &&
        (!filter.attempts ||
          challenge.attempts < filter.attempts.$lt) &&
        (!filter.updatedAt ||
          challenge.updatedAt > filter.updatedAt.$gt)
        ? challenge
        : null
    )
  );
  t.mock.method(OTPVerification, "updateOne", async (_filter, update) => {
    Object.assign(challenge, update.$set);
    return { modifiedCount: 1 };
  });
  t.mock.method(globalThis, "fetch", async () => {
    emailAttempts += 1;
    if (emailAttempts === 1) throw new TypeError("temporary network failure");
    return new Response(JSON.stringify({ id: "signup-recovery-email" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  t.mock.method(console, "error", () => {});

  const credentials = {
    name: "Nishree Customer",
    email: "customer@example.test",
    password: "correct-password",
  };
  await assert.rejects(registerUser(credentials), {
    statusCode: 503,
    code: "OTP_EMAIL_DELIVERY_FAILED",
  });
  assert.ok(user);
  assert.equal(user.isEmailVerified, false);
  assert.ok(challenge.revokedAt);

  challenge.updatedAt = new Date(Date.now() - 61_000);
  const recoveredSignup = await registerUser(credentials);
  assert.equal(recoveredSignup.resumed, true);
  assert.equal(recoveredSignup.otpRequired, true);
  assert.equal(userCreateCount, 1);
  assert.equal(emailAttempts, 2);
  assert.equal(challenge.revokedAt, null);

  passwordMatches = false;
  await assert.rejects(
    resendUserRegistrationOtp({
      email: credentials.email,
      password: "wrong-password",
    }),
    { statusCode: 400 }
  );
  passwordMatches = true;
  challenge = null;
  const recoveredResend = await resendUserRegistrationOtp({
    email: credentials.email,
    password: credentials.password,
  });
  assert.equal(recoveredResend.otpRequired, true);
  assert.equal(userCreateCount, 1);
  assert.equal(emailAttempts, 3);
});
