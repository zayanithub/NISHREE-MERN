import assert from "node:assert/strict";
import { Writable } from "node:stream";
import test from "node:test";

process.env.CLOUDINARY_CLOUD_NAME ||= "test-cloud";
process.env.CLOUDINARY_API_KEY ||= "test-key";
process.env.CLOUDINARY_API_SECRET ||= "test-secret";

const [{ default: cloudinary }, { default: StoreSettings }, { uploadWelcomeOfferImage }] = await Promise.all([
  import("../config/cloudinary.js"),
  import("../models/StoreSettings.js"),
  import("../service/welcomeOfferImageService.js"),
]);

const validJpeg = () => ({
  originalname: "welcome.jpg",
  mimetype: "image/jpeg",
  buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
});

const mockCurrentSettings = (t, values) => {
  let index = 0;
  t.mock.method(StoreSettings, "findOne", () => {
    const result = values[Math.min(index, values.length - 1)];
    index += 1;
    return { select: () => ({ lean: async () => result }) };
  });
};

const mockUpload = (t, resultOrError, events = []) => {
  t.mock.method(cloudinary.uploader, "upload_stream", (_options, callback) => new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
    final(done) {
      events.push("upload-complete");
      callback(resultOrError instanceof Error ? resultOrError : null, resultOrError);
      done();
    },
  }));
};

test("successful replacement commits the new reference before cleaning old assets", async (t) => {
  const events = [];
  mockUpload(t, {
    secure_url: "https://res.cloudinary.com/nishree/image/upload/v123/welcome.webp",
    public_id: "welcome/new",
  }, events);
  mockCurrentSettings(t, [{
    welcomeOfferImagePublicId: "welcome/old",
    welcomeOfferImageCleanupQueue: [],
  }]);

  const updates = [];
  t.mock.method(StoreSettings, "updateOne", async (_filter, update) => {
    updates.push(update);
    return { acknowledged: true };
  });
  t.mock.method(StoreSettings, "findOneAndUpdate", (_filter, update) => {
    events.push("database-committed");
    assert.equal(update.$set.welcomeOfferImagePublicId, "welcome/new");
    assert.equal(update.$addToSet.welcomeOfferImageCleanupQueue, "welcome/old");
    return {
      lean: async () => ({
        welcomeOfferImagePublicId: "welcome/new",
        welcomeOfferImageCleanupQueue: ["welcome/old"],
      }),
    };
  });
  t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
    events.push(`deleted:${publicId}`);
    return { result: "ok" };
  });

  const result = await uploadWelcomeOfferImage(validJpeg(), "admin-id");

  assert.equal(result.image, "https://res.cloudinary.com/nishree/image/upload/v123/welcome.webp");
  assert.equal(result.cleanupWarning, null);
  assert.deepEqual(events, ["upload-complete", "database-committed", "deleted:welcome/old"]);
  assert.deepEqual(updates[0].$setOnInsert, { key: "main" });
  assert.deepEqual(updates[1].$pull, { welcomeOfferImageCleanupQueue: "welcome/old" });
});

test("Cloudinary upload failures never update settings or delete the current image", async (t) => {
  const events = [];
  mockUpload(t, new Error("Cloudinary unavailable"), events);
  mockCurrentSettings(t, [{ welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] }]);
  t.mock.method(StoreSettings, "updateOne", async () => ({ acknowledged: true }));
  t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
    events.push(`deleted:${publicId}`);
    return { result: "ok" };
  });
  t.mock.method(StoreSettings, "findOneAndUpdate", () => {
    events.push("database-update");
    return { lean: async () => null };
  });

  await assert.rejects(uploadWelcomeOfferImage(validJpeg(), "admin-id"), {
    statusCode: 502,
    message: "The welcome image could not be uploaded.",
  });
  assert.deepEqual(events, ["upload-complete"]);
});

test("database failures clean only the uncommitted upload and preserve the old asset", async (t) => {
  const events = [];
  mockUpload(t, { secure_url: "https://res.cloudinary.com/nishree/image/upload/v123/new.jpg", public_id: "welcome/new" }, events);
  mockCurrentSettings(t, [
    { welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] },
    { welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] },
  ]);
  t.mock.method(StoreSettings, "updateOne", async () => ({ acknowledged: true }));
  t.mock.method(StoreSettings, "findOneAndUpdate", () => {
    throw new Error("Database update failed");
  });
  t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
    events.push(`deleted:${publicId}`);
    return { result: "ok" };
  });

  await assert.rejects(uploadWelcomeOfferImage(validJpeg(), "admin-id"), /Database update failed/);
  assert.deepEqual(events, ["upload-complete", "deleted:welcome/new"]);
});

test("ambiguous database failures keep an image that is confirmed as current", async (t) => {
  const events = [];
  mockUpload(t, { secure_url: "https://res.cloudinary.com/nishree/image/upload/v123/new.jpg", public_id: "welcome/new" }, events);
  mockCurrentSettings(t, [
    { welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] },
    { welcomeOfferImagePublicId: "welcome/new", welcomeOfferImageCleanupQueue: ["welcome/old"] },
  ]);
  t.mock.method(StoreSettings, "updateOne", async () => ({ acknowledged: true }));
  t.mock.method(StoreSettings, "findOneAndUpdate", () => {
    throw new Error("Connection lost after commit");
  });
  t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
    events.push(`deleted:${publicId}`);
    return { result: "ok" };
  });

  const result = await uploadWelcomeOfferImage(validJpeg(), "admin-id");
  assert.equal(result.image, "https://res.cloudinary.com/nishree/image/upload/v123/new.jpg");
  assert.deepEqual(events, ["upload-complete", "deleted:welcome/old"]);
});

test("concurrent replacement conflicts remove the unused upload, not the current image", async (t) => {
  const events = [];
  mockUpload(t, { secure_url: "https://res.cloudinary.com/nishree/image/upload/v123/new.jpg", public_id: "welcome/new" }, events);
  mockCurrentSettings(t, [{ welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] }]);
  t.mock.method(StoreSettings, "updateOne", async () => ({ acknowledged: true }));
  t.mock.method(StoreSettings, "findOneAndUpdate", () => ({ lean: async () => null }));
  t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
    events.push(`deleted:${publicId}`);
    return { result: "ok" };
  });

  await assert.rejects(uploadWelcomeOfferImage(validJpeg(), "admin-id"), { statusCode: 409 });
  assert.deepEqual(events, ["upload-complete", "deleted:welcome/new"]);
});

test("failed old-image cleanup stays queued and surfaces a warning", async (t) => {
  mockUpload(t, { secure_url: "https://res.cloudinary.com/nishree/image/upload/v123/new.jpg", public_id: "welcome/new" });
  mockCurrentSettings(t, [{ welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] }]);
  t.mock.method(StoreSettings, "updateOne", async () => ({ acknowledged: true }));
  t.mock.method(StoreSettings, "findOneAndUpdate", () => ({
    lean: async () => ({
      welcomeOfferImagePublicId: "welcome/new",
      welcomeOfferImageCleanupQueue: ["welcome/old"],
    }),
  }));
  t.mock.method(cloudinary.uploader, "destroy", async () => {
    throw new Error("Cloudinary delete failed");
  });

  const result = await uploadWelcomeOfferImage(validJpeg(), "admin-id");
  assert.match(result.cleanupWarning, /queued for cleanup/);
});

test("failed cleanup of an uncommitted upload is recorded for retry", async (t) => {
  const cleanupQueue = [];
  mockUpload(t, { secure_url: "https://res.cloudinary.com/nishree/image/upload/v123/new.jpg", public_id: "welcome/new" });
  mockCurrentSettings(t, [
    { welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] },
    { welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] },
  ]);
  t.mock.method(StoreSettings, "updateOne", async (_filter, update) => {
    if (update.$addToSet) cleanupQueue.push(update.$addToSet.welcomeOfferImageCleanupQueue);
    return { acknowledged: true };
  });
  t.mock.method(StoreSettings, "findOneAndUpdate", () => {
    throw new Error("Database update failed");
  });
  t.mock.method(cloudinary.uploader, "destroy", async () => {
    throw new Error("Cloudinary delete failed");
  });

  await assert.rejects(uploadWelcomeOfferImage(validJpeg(), "admin-id"), /Database update failed/);
  assert.deepEqual(cleanupQueue, ["welcome/new"]);
});

test("unverifiable database failures keep the new image queued without deleting a possible current asset", async (t) => {
  const cleanupQueue = [];
  mockUpload(t, { secure_url: "https://res.cloudinary.com/nishree/image/upload/v123/new.jpg", public_id: "welcome/new" });
  let settingsRead = 0;
  t.mock.method(StoreSettings, "findOne", () => {
    settingsRead += 1;
    if (settingsRead === 1) {
      return { select: () => ({ lean: async () => ({ welcomeOfferImagePublicId: "welcome/old", welcomeOfferImageCleanupQueue: [] }) }) };
    }
    throw new Error("Database read failed");
  });
  t.mock.method(StoreSettings, "updateOne", async (_filter, update) => {
    if (update.$addToSet) cleanupQueue.push(update.$addToSet.welcomeOfferImageCleanupQueue);
    return { acknowledged: true };
  });
  t.mock.method(StoreSettings, "findOneAndUpdate", () => {
    throw new Error("Database update failed");
  });
  t.mock.method(cloudinary.uploader, "destroy", async () => {
    assert.fail("A potentially current image must not be deleted.");
  });

  await assert.rejects(uploadWelcomeOfferImage(validJpeg(), "admin-id"), /Database update failed/);
  assert.deepEqual(cleanupQueue, ["welcome/new"]);
});
