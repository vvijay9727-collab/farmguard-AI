import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_DIR = path.resolve(__dirname, "../uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_IMAGE_COUNT = 5;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || ".jpg";
    const randomName = `${Date.now()}-${crypto.randomBytes(12).toString("hex")}${ext}`;
    cb(null, randomName);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const validMime = Boolean(MIME_TO_EXT[file.mimetype]);
  const validExt = ALLOWED_EXTENSIONS.has(ext);

  if (!validMime || !validExt) {
    const err = new Error("Only JPG, PNG, and WEBP image files are allowed.");
    err.code = "INVALID_FILE_TYPE";
    return cb(err);
  }
  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_IMAGE_COUNT,
  },
});

/**
 * Verify actual file signature (magic bytes) so renamed non-image files (e.g. .exe -> .jpg) are rejected.
 */
export function hasValidImageMagicBytes(filePath) {
  const fd = fs.openSync(filePath, "r");
  try {
    const buffer = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buffer, 0, 12, 0);
    if (bytesRead < 4) return false;

    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isWebp =
      bytesRead >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";

    return isJpeg || isPng || isWebp;
  } finally {
    fs.closeSync(fd);
  }
}

export function removeUploadedFiles(files = []) {
  for (const file of files) {
    const filePath = typeof file === "string" ? file : file?.path;
    if (!filePath) continue;
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function removeStoredImageUrls(urls = []) {
  for (const url of urls) {
    if (typeof url !== "string" || !url.startsWith("/uploads/")) continue;
    const safeName = path.basename(url);
    const fullPath = path.join(UPLOADS_DIR, safeName);
    const ext = path.extname(safeName);
    const thumbPath = path.join(
      UPLOADS_DIR,
      `${safeName.slice(0, safeName.length - ext.length)}-thumb.webp`
    );
    for (const candidate of [fullPath, thumbPath]) {
      try {
        if (fs.existsSync(candidate)) {
          fs.unlinkSync(candidate);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export function uploadProductImages(req, res, next) {
  upload.array("images", MAX_IMAGE_COUNT)(req, res, (err) => {
    if (err) {
      if (req.files?.length) {
        removeUploadedFiles(req.files);
      }
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            error: "Each image must be 2 MB or smaller.",
          });
        }
        if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
          return res.status(400).json({
            error: "You can upload a maximum of 5 images.",
          });
        }
        return res.status(400).json({ error: err.message });
      }
      return res.status(400).json({
        error: err.message || "Invalid file upload.",
      });
    }

    const files = req.files || [];
    for (const file of files) {
      if (!hasValidImageMagicBytes(file.path)) {
        removeUploadedFiles(files);
        return res.status(400).json({
          error: "Uploaded file is not a valid JPG, PNG, or WEBP image.",
        });
      }
    }

    return next();
  });
}
