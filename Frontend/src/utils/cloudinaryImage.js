const RESPONSIVE_WIDTHS = [160, 220, 320, 480, 640, 768, 960, 1280, 1600, 1920];
const MAX_IMAGE_WIDTH = 2000;

function getCloudinaryUrl(src) {
  if (typeof src !== 'string' || !src) return null;

  try {
    const url = new URL(src);
    const path = url.pathname.split('/');
    const uploadIndex = path.findIndex((segment, index) =>
      segment === 'upload' && path[index - 1] === 'image',
    );

    if (
      url.protocol !== 'https:'
      || url.hostname !== 'res.cloudinary.com'
      || uploadIndex === -1
      || url.search
      || path.some((segment) => /^s--[\w-]+--$/.test(segment))
    ) {
      return null;
    }

    return { url, path, uploadIndex };
  } catch {
    return null;
  }
}

function createCloudinaryVariant(image, width) {
  const { url, uploadIndex } = image;
  const path = [...image.path];
  const versionIndex = path.findIndex((segment, index) =>
    index > uploadIndex && /^v\d+$/.test(segment),
  );
  const insertionIndex = versionIndex === -1 ? uploadIndex + 1 : versionIndex;
  path.splice(insertionIndex, 0, `f_auto,q_auto,c_limit,w_${width}`);

  const variant = new URL(url);
  variant.pathname = path.join('/');
  return variant.href;
}

export function getCloudinaryResponsiveSources(src, intrinsicWidth) {
  const image = getCloudinaryUrl(src);
  if (!image) return null;

  const parsedWidth = Number(intrinsicWidth);
  const maxWidth = Math.min(
    MAX_IMAGE_WIDTH,
    parsedWidth > 0 ? Math.max(220, parsedWidth * 2) : 1600,
  );
  const widths = RESPONSIVE_WIDTHS.filter((width) => width <= maxWidth);
  const srcSet = widths
    .map((width) => `${createCloudinaryVariant(image, width)} ${width}w`)
    .join(', ');

  return {
    src: createCloudinaryVariant(image, widths[widths.length - 1]),
    srcSet,
  };
}
