import {
  Env,
  StandardCheckoutClient,
} from "@phonepe-pg/pg-sdk-node";

const phonePeBaseUrls = {
  SANDBOX: "https://api-preprod.phonepe.com/apis/pg-sandbox",
  PRODUCTION: "https://api.phonepe.com/apis/pg",
};

const normalizeEnvironment = (value) =>
  typeof value === "string" ? value.trim().toUpperCase() : "";

const getGatewayConfigurationIssues = (env) => {
  const issues = [];
  const clientId = env.PHONEPE_CLIENT_ID?.trim();
  const clientSecret = env.PHONEPE_CLIENT_SECRET?.trim();
  const clientVersion = Number(env.PHONEPE_CLIENT_VERSION);
  const environment = normalizeEnvironment(env.PHONEPE_ENV);
  const configuredBaseUrl = env.PHONEPE_BASE_URL?.trim().replace(/\/+$/, "");
  const expectedBaseUrl = phonePeBaseUrls[environment];

  if (!clientId) issues.push("PHONEPE_CLIENT_ID is missing.");
  if (!clientSecret) issues.push("PHONEPE_CLIENT_SECRET is missing.");
  if (
    !env.PHONEPE_CLIENT_VERSION?.trim() ||
    !Number.isSafeInteger(clientVersion) ||
    clientVersion < 1
  ) {
    issues.push("PHONEPE_CLIENT_VERSION must be a positive integer.");
  }
  if (!expectedBaseUrl) {
    issues.push("PHONEPE_ENV must be SANDBOX or PRODUCTION.");
  } else if (configuredBaseUrl !== expectedBaseUrl) {
    issues.push(
      `PHONEPE_BASE_URL must match the ${environment} SDK environment.`
    );
  }

  return { issues, clientId, clientSecret, clientVersion, environment };
};

const getRedirectConfigurationIssue = (env) => {
  const value = env.PHONEPE_REDIRECT_URL?.trim();
  if (!value) return "PHONEPE_REDIRECT_URL is missing.";

  let redirectUrl;
  try {
    redirectUrl = new URL(value);
  } catch {
    return "PHONEPE_REDIRECT_URL must be a valid HTTP or HTTPS URL.";
  }

  const environment = normalizeEnvironment(env.PHONEPE_ENV);
  if (
    !["http:", "https:"].includes(redirectUrl.protocol) ||
    redirectUrl.username ||
    redirectUrl.password
  ) {
    return "PHONEPE_REDIRECT_URL must be HTTP(S) and contain no credentials.";
  }
  if (environment === "PRODUCTION" && redirectUrl.protocol !== "https:") {
    return "PHONEPE_REDIRECT_URL must use HTTPS in PRODUCTION.";
  }
  const redirectHost = redirectUrl.hostname.toLowerCase();
  if (
    environment === "PRODUCTION" &&
    (redirectHost === "localhost" ||
      redirectHost.endsWith(".localhost") ||
      redirectHost === "127.0.0.1" ||
      redirectHost === "[::1]")
  ) {
    return "PHONEPE_REDIRECT_URL must use a public host in PRODUCTION.";
  }

  return null;
};

const getWebhookConfigurationIssues = (env) => {
  const authType = String(env.PHONEPE_WEBHOOK_AUTH_TYPE || "HMAC")
    .trim()
    .toUpperCase();
  if (authType === "HMAC") {
    return [
      ...(!env.PHONEPE_WEBHOOK_CHECKSUM_KEY_ID?.trim()
        ? ["PHONEPE_WEBHOOK_CHECKSUM_KEY_ID is missing."]
        : []),
      ...(!env.PHONEPE_WEBHOOK_CHECKSUM_SECRET?.trim()
        ? ["PHONEPE_WEBHOOK_CHECKSUM_SECRET is missing."]
        : []),
    ];
  }
  if (authType === "SHA") {
    return [
      ...(!env.PHONEPE_WEBHOOK_USERNAME?.trim()
        ? ["PHONEPE_WEBHOOK_USERNAME is missing."]
        : []),
      ...(!env.PHONEPE_WEBHOOK_PASSWORD?.trim()
        ? ["PHONEPE_WEBHOOK_PASSWORD is missing."]
        : []),
    ];
  }
  return ["PHONEPE_WEBHOOK_AUTH_TYPE must be HMAC or SHA."];
};

export const getPhonePeConfigurationStatus = (env = process.env) => {
  const gateway = getGatewayConfigurationIssues(env);
  const redirectIssue = getRedirectConfigurationIssue(env);
  const webhookIssues = getWebhookConfigurationIssues(env);
  const issues = [
    ...gateway.issues,
    ...(redirectIssue ? [redirectIssue] : []),
    ...webhookIssues,
  ];

  return {
    ready: issues.length === 0,
    gatewayReady: gateway.issues.length === 0,
    redirectReady: !redirectIssue,
    webhookReady: webhookIssues.length === 0,
    environment: gateway.environment || null,
    issues,
  };
};

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const getPhonePeClient = () => {
  const {
    issues,
    clientId,
    clientSecret,
    clientVersion,
    environment,
  } = getGatewayConfigurationIssues(process.env);

  if (issues.length) {
    throw createError(
      `PhonePe gateway configuration is invalid: ${issues.join(" ")}`,
      503
    );
  }

  // The official SDK selects its API host from Env; PHONEPE_BASE_URL is a
  // consistency check and must match that environment's documented host.
  return StandardCheckoutClient.getInstance(
    clientId,
    clientSecret,
    clientVersion,
    environment === "PRODUCTION" ? Env.PRODUCTION : Env.SANDBOX,
    false
  );
};

export const getPhonePeWebhookCredentials = () => {
  const authType = String(
    process.env.PHONEPE_WEBHOOK_AUTH_TYPE || "HMAC"
  ).trim().toUpperCase();

  if (authType === "HMAC") {
    const keyId = process.env.PHONEPE_WEBHOOK_CHECKSUM_KEY_ID?.trim();
    const secret = process.env.PHONEPE_WEBHOOK_CHECKSUM_SECRET?.trim();
    if (!keyId || !secret) {
      throw createError(
        "PhonePe HMAC webhook credentials are not configured.",
        503
      );
    }

    return { authType, keyId, secret };
  }

  if (authType === "SHA") {
    const username = process.env.PHONEPE_WEBHOOK_USERNAME?.trim();
    const password = process.env.PHONEPE_WEBHOOK_PASSWORD?.trim();
    if (!username || !password) {
      throw createError(
        "PhonePe SHA webhook credentials are not configured.",
        503
      );
    }

    return { authType, username, password };
  }

  throw createError(
    "PHONEPE_WEBHOOK_AUTH_TYPE must be HMAC or SHA.",
    503
  );
};

export const getPhonePeRedirectUrl = (paymentId) => {
  const issue = getRedirectConfigurationIssue(process.env);
  if (issue) {
    throw createError(`PhonePe redirect configuration is invalid: ${issue}`, 503);
  }

  const redirectUrl = new URL(process.env.PHONEPE_REDIRECT_URL.trim());
  redirectUrl.searchParams.set("paymentId", String(paymentId));
  return redirectUrl.toString();
};
