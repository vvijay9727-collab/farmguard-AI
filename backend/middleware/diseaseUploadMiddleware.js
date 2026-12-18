import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import {
  ALLOWED_EXTENSIONS,
  MIME_TO_EXT,
  hasValidImageMagicBytes,
  removeUploadedFiles,
} from "./uploadMiddleware.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Private directory — MUST NOT be exposed via express.static()
export const PRIVATE_DISEASE_DIR = path.resolve(
  __dirname,
  "../private_uploads/disease"
);
fs.mkdirSync(PRIVATE_DISEASE_DIR, { recursive: true });

const MAX_DISEASE_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(PRIVATE_DISEASE_DIR, { recursive: true });
    cb(null, PRIVATE_DISEASE_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || ".jpg";
    const safeRandom = `${Date.now()}-${crypto.randomBytes(12).toString("hex")}${ext}`;
    cb(null, safeRandom);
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

const diseaseUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_DISEASE_FILE_BYTES,
    files: 1,
  },
});

export function uploadDiseaseImage(req, res, next) {
  diseaseUpload.single("image")(req, res, (err) => {
    if (err) {
      if (req.file) {
        removeUploadedFiles([req.file]);
      }
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            error: "Image is too large. Maximum allowed size is 4 MB.",
            errorCode: "FILE_TOO_LARGE",
          });
        }
        return res.status(400).json({
          error: err.message || "Invalid image upload.",
          errorCode: "INVALID_FILE",
        });
      }
      return res.status(400).json({
        error: err.message || "Only JPG, PNG, and WEBP image files are allowed.",
        errorCode: "INVALID_FILE",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: "Please upload one plant photo to analyze.",
        errorCode: "INVALID_FILE",
      });
    }

    if (!hasValidImageMagicBytes(req.file.path)) {
      removeUploadedFiles([req.file]);
      return res.status(400).json({
        error: "Uploaded file content is not a valid JPG, PNG, or WEBP image.",
        errorCode: "INVALID_FILE",
      });
    }

    return next();
  });
}

export function resolvePrivateDiseaseImagePath(filename) {
  if (!filename || typeof filename !== "string") return null;
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename) return null;
  return path.join(PRIVATE_DISEASE_DIR, safeName);
}

export function removePrivateDiseaseImageFile(filename) {
  const full = resolvePrivateDiseaseImagePath(filename);
  if (!full) return;
  try {
    if (fs.existsSync(full)) {
      fs.unlinkSync(full);
    }
  } catch {
    // Non-fatal cleanup error
  }
}
