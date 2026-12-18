const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp)$/i;

export function isSupportedImageFile(file) {
  if (!file) return false;
  return (
    ALLOWED_IMAGE_TYPES.has(file.type) ||
    (!file.type && ALLOWED_EXT_REGEX.test(file.name || ""))
  );
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Compresses an image file in the browser using HTML5 Canvas
 * (max width/height 1024px, JPEG quality 0.72) to save mobile data.
 */
export async function compressImageFile(
  file,
  { maxDimension = 1024, quality = 0.72 } = {}
) {
  const originalSize = file.size;

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not read image file."));
      element.src = imageUrl;
    });

    let targetWidth = img.naturalWidth || img.width;
    let targetHeight = img.naturalHeight || img.height;

    if (targetWidth > maxDimension || targetHeight > maxDimension) {
      if (targetWidth >= targetHeight) {
        targetHeight = Math.round((targetHeight * maxDimension) / targetWidth);
        targetWidth = maxDimension;
      } else {
        targetWidth = Math.round((targetWidth * maxDimension) / targetHeight);
        targetHeight = maxDimension;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { file, originalSize, compressedSize: file.size };
    }

    // Fill white background in case PNG/WEBP has transparency before JPEG encoding
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );

    if (!blob) {
      return { file, originalSize, compressedSize: file.size };
    }

    // Keep original if it was already smaller and within dimensions
    if (
      blob.size >= file.size &&
      (img.naturalWidth || img.width) <= maxDimension &&
      (img.naturalHeight || img.height) <= maxDimension
    ) {
      return { file, originalSize, compressedSize: file.size };
    }

    const baseName = (file.name || "photo").replace(/\.[^.]+$/, "");
    const compressedFile = new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      originalSize,
      compressedSize: compressedFile.size,
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function compressImageBatch(files, onProgress) {
  const results = [];
  const total = files.length;

  for (let i = 0; i < total; i += 1) {
    const result = await compressImageFile(files[i]);
    results.push(result);
    if (onProgress) {
      onProgress(i + 1, total);
    }
  }

  return results;
}
