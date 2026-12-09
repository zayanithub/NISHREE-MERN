import { Readable } from "node:stream";
import cloudinary, { assertCloudinaryConfigured } from "../config/cloudinary.js";
import StoreSettings from "../models/StoreSettings.js";
import { validateWelcomeOfferImageFile } from "./welcomeOfferImageValidation.js";

const createError = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const settingsFilter = { key: "main" };

const removeCloudinaryImage = async (publicId) => {
  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    invalidate: true,
  });
  if (result.result !== "ok" && result.result !== "not found") {
    throw createError("Cloudinary could not remove a replaced welcome image.", 502);
  }
};

const uploadBuffer = (file) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "nishree-attaire/welcome-offer",
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
        use_filename: false,
        unique_filename: true,
        overwrite: false,
      },
      (error, result) => {
        if (error) return reject(createError("The welcome image could not be uploaded.", 502));
        if (!result?.secure_url || !result?.public_id) {
          return reject(createError("Image storage returned invalid welcome image details.", 502));
        }
        return resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    Readable.from([file.buffer]).pipe(stream);
  });

const ensureSettingsRecord = async () => {
  try {
    await StoreSettings.updateOne(
      settingsFilter,
      { $setOnInsert: { key: "main" } },
      { upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
};

const getSettings = () =>
  StoreSettings.findOne(settingsFilter)
    .select("welcomeOfferImagePublicId welcomeOfferImageCleanupQueue")
    .lean();

const addCleanupCandidate = async (publicId) => {
  try {
    await StoreSettings.updateOne(
      settingsFilter,
      { $addToSet: { welcomeOfferImageCleanupQueue: publicId } },
      { upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    console.error("Orphaned welcome image could not be queued for cleanup:", error.message);
  }
};

const deleteUploadedAssetOrQueue = async (publicId) => {
  try {
    await removeCloudinaryImage(publicId);
    return true;
  } catch (error) {
    console.error("Uncommitted welcome image cleanup failed:", error.message);
    await addCleanupCandidate(publicId);
    return false;
  }
};

const retryQueuedCleanup = async (publicIds, currentPublicId) => {
  let cleanupFailed = false;
  for (const publicId of new Set(publicIds.filter((id) => id && id !== currentPublicId))) {
    try {
      await removeCloudinaryImage(publicId);
      await StoreSettings.updateOne(
        settingsFilter,
        { $pull: { welcomeOfferImageCleanupQueue: publicId } }
      );
    } catch (error) {
      cleanupFailed = true;
      console.error("Queued welcome image cleanup failed:", error.message);
    }
  }
  return cleanupFailed;
};

export const uploadWelcomeOfferImage = async (file, adminId) => {
  validateWelcomeOfferImageFile(file);

  try {
    assertCloudinaryConfigured();
  } catch (error) {
    throw createError(error.message, 503);
  }

  await ensureSettingsRecord();
  const currentSettings = await getSettings();
  const previousPublicId = currentSettings?.welcomeOfferImagePublicId || "";
  let uploadedAsset;
  try {
    uploadedAsset = await uploadBuffer(file);
  } catch (error) {
    throw error;
  }

  const update = {
    $set: {
      welcomeOfferImagePublicId: uploadedAsset.publicId,
      "welcomeOfferModal.image": uploadedAsset.url,
      "welcomeOfferModal.revision": Math.max(
        Date.now(),
        Number(currentSettings?.welcomeOfferModal?.revision || 0) + 1
      ),
      updatedBy: adminId,
    },
  };
  if (previousPublicId) {
    update.$addToSet = { welcomeOfferImageCleanupQueue: previousPublicId };
  }

  const filter = previousPublicId
    ? { ...settingsFilter, welcomeOfferImagePublicId: previousPublicId }
    : {
      ...settingsFilter,
      $or: [
        { welcomeOfferImagePublicId: "" },
        { welcomeOfferImagePublicId: null },
        { welcomeOfferImagePublicId: { $exists: false } },
      ],
    };

  let savedSettings;
  try {
    savedSettings = await StoreSettings.findOneAndUpdate(
      filter,
      update,
      { returnDocument: "after", runValidators: true }
    ).lean();
  } catch (error) {
    let observedSettings;
    try {
      observedSettings = await getSettings();
    } catch (verificationError) {
      await addCleanupCandidate(uploadedAsset.publicId);
      console.error("Could not verify welcome image save after a database error:", verificationError.message);
      throw error;
    }

    if (observedSettings?.welcomeOfferImagePublicId === uploadedAsset.publicId) {
      savedSettings = observedSettings;
    } else {
      await deleteUploadedAssetOrQueue(uploadedAsset.publicId);
      throw error;
    }
  }

  if (!savedSettings) {
    await deleteUploadedAssetOrQueue(uploadedAsset.publicId);
    throw createError("Welcome image settings changed during upload. Please try again.", 409);
  }

  const cleanupFailed = await retryQueuedCleanup(
    savedSettings.welcomeOfferImageCleanupQueue || [],
    uploadedAsset.publicId
  );
  return {
    image: uploadedAsset.url,
    cleanupWarning: cleanupFailed
      ? "The new image was saved. Some replaced images are queued for cleanup and will be retried on the next upload."
      : null,
  };
};
