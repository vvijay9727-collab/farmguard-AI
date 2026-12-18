import fs from "fs";
import path from "path";
import sharp from "sharp";
import { UPLOADS_DIR } from "../middleware/uploadMiddleware.js";

const THUMB_WIDTH = 320;
const THUMB_SUFFIX = "-thumb.webp";

export function getThumbnailFilename(originalFilename) {
  const ext = path.extname(originalFilename);
  const base = originalFilename.slice(0, originalFilename.length - ext.length);
  return `${base}${THUMB_SUFFIX}`;
}

export function getThumbnailUrl(imageUrl) {
  if (typeof imageUrl !== "string" || !imageUrl.startsWith("/uploads/")) {
    return null;
  }
  const baseName = path.basename(imageUrl);
  if (baseName.endsWith(THUMB_SUFFIX)) return imageUrl;
  return `/uploads/${getThumbnailFilename(baseName)}`;
}

/**
 * Generates a ~320px-wide WebP thumbnail next to an uploaded image file.
 * Returns the thumbnail URL on success or falls back to original URL on failure.
 */
export async function generateThumbnailForUpload(file) {
  if (!file?.path || !file?.filename) return null;
  const thumbFilename = getThumbnailFilename(file.filename);
  const thumbPath = path.join(UPLOADS_DIR, thumbFilename);
  try {
    await sharp(file.path)
      .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
      .webp({ quality: 72 })
      .toFile(thumbPath);
    return `/uploads/${thumbFilename}`;
  } catch {
    return `/uploads/${file.filename}`;
  }
}

/**
 * Returns existing thumbnail URL, lazily generates one for legacy products if the
 * original image exists in uploads, or safely falls back to the original imageUrl.
 */
export async function ensureThumbnailUrl(imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string") return null;
  if (!imageUrl.startsWith("/uploads/")) return imageUrl;

  const originalName = path.basename(imageUrl);
  if (originalName.endsWith(THUMB_SUFFIX)) return imageUrl;

  const thumbName = getThumbnailFilename(originalName);
  const thumbPath = path.join(UPLOADS_DIR, thumbName);
  const originalPath = path.join(UPLOADS_DIR, originalName);

  if (fs.existsSync(thumbPath)) {
    return `/uploads/${thumbName}`;
  }

  if (fs.existsSync(originalPath)) {
    try {
      await sharp(originalPath)
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .webp({ quality: 72 })
        .toFile(thumbPath);
      return `/uploads/${thumbName}`;
    } catch {
      return imageUrl;
    }
  }

  return imageUrl;
}
