export const MAX_WELCOME_OFFER_IMAGE_SIZE = 5 * 1024 * 1024;

const MIME_BY_EXTENSION = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const hasValidImageSignature = (bytes, mimeType) => {
  if (mimeType === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === 'image/png') return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  if (mimeType === 'image/webp') {
    return String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
      && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  }
  return false;
};

export const validateWelcomeOfferImageSelection = async (file) => {
  if (!file) throw new Error('Choose an image to upload.');

  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (MIME_BY_EXTENSION[extension] !== file.type) {
    throw new Error('Choose a JPG, PNG, or WebP image.');
  }
  if (file.size === 0) throw new Error('The selected image is empty. Choose another file.');
  if (file.size > MAX_WELCOME_OFFER_IMAGE_SIZE) {
    throw new Error('The image must be 5 MB or smaller.');
  }

  let signatureBytes;
  try {
    signatureBytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  } catch {
    throw new Error('The selected image could not be read. Choose another file.');
  }
  if (!hasValidImageSignature(signatureBytes, file.type)) {
    throw new Error('The file contents do not match its image format. Choose another image.');
  }
};
