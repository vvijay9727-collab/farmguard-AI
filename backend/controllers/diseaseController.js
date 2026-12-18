import fs from "fs";
import path from "path";
import DiseaseDetection, {
  ALLOWED_DISEASE_LANGUAGES,
} from "../models/DiseaseDetection.js";
import { ensureDatabaseReady, findOwnedDocument } from "../utils/ownership.js";
import {
  removePrivateDiseaseImageFile,
  resolvePrivateDiseaseImagePath,
} from "../middleware/diseaseUploadMiddleware.js";
import {
  analyzeCropDiseaseImage,
  GeminiServiceError,
} from "../services/geminiService.js";

const DEFAULT_DISEASE_DAILY_LIMIT = 20;

function getDailyDiseaseLimit() {
  const parsed = Number(process.env.DISEASE_DAILY_LIMIT);
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_DISEASE_DAILY_LIMIT;
}

function getStartOfUtcDay() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

/**
 * POST /api/disease-detection/analyze
 * Farmer-only endpoint. Analyzes uploaded private photo via Gemini Vision structured output,
 * validates + sanitizes output, and saves report ONLY on valid completion.
 */
export async function analyzePlantDisease(req, res) {
  const uploadedFile = req.file;
  const cleanupTemp = () => {
    if (uploadedFile?.filename) {
      removePrivateDiseaseImageFile(uploadedFile.filename);
    }
  };

  if (!ensureDatabaseReady(res)) {
    cleanupTemp();
    return;
  }

  try {
    const rawLang = req.body?.language;
    const language =
      rawLang === undefined || rawLang === ""
        ? req.user?.preferredLanguage || "en"
        : String(rawLang).trim();

    if (!ALLOWED_DISEASE_LANGUAGES.includes(language)) {
      cleanupTemp();
      return res.status(400).json({
        error: "Language must be te, hi, or en.",
        errorCode: "VALIDATION_ERROR",
      });
    }

    const cropName =
      typeof req.body?.cropName === "string"
        ? req.body.cropName.trim().slice(0, 120)
        : "";

    // Check daily per-farmer scan limit before invoking Gemini
    const dailyLimit = getDailyDiseaseLimit();
    const todayCount = await DiseaseDetection.countDocuments({
      farmerId: req.user._id,
      createdAt: { $gte: getStartOfUtcDay() },
    });
    if (todayCount >= dailyLimit) {
      cleanupTemp();
      return res.status(429).json({
        error: "Daily crop disease scan limit reached. Please try again tomorrow.",
        errorCode: "RATE_LIMIT",
      });
    }

    const imageBuffer = fs.readFileSync(uploadedFile.path);
    const { result, modelUsed } = await analyzeCropDiseaseImage({
      imageBuffer,
      mimeType: uploadedFile.mimetype || "image/jpeg",
      cropName,
      language,
    });

    // Save report ONLY after Gemini response passes Zod + safety validation
    const saved = await DiseaseDetection.create({
      farmerId: req.user._id,
      imagePath: uploadedFile.filename,
      cropName: result.cropName || cropName || "Plant",
      diseaseName: result.diseaseName || "",
      isHealthy: result.isHealthy,
      symptoms: result.symptoms,
      severity: result.severity,
      confidence: result.confidence,
      treatment: result.treatment,
      prevention: result.prevention,
      expertAdvice: result.expertAdvice,
      needsMoreImages: result.needsMoreImages,
      moreImagesReason: result.moreImagesReason || "",
      language,
    });

    return res.status(201).json({
      report: saved.toSafeJSON(),
      modelUsed,
    });
  } catch (err) {
    cleanupTemp();
    if (err instanceof GeminiServiceError) {
      return res.status(err.httpStatus).json({
        error: err.message,
        errorCode: err.code,
      });
    }
    return res.status(500).json({
      error: "Could not analyze plant photo right now. Please try again.",
      errorCode: "AI_UNKNOWN_ERROR",
    });
  }
}

export async function listDiseaseHistory(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(30, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));

    const filter = { farmerId: req.user._id };
    const totalItems = await DiseaseDetection.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);

    const docs = await DiseaseDetection.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * limit)
      .limit(limit);

    return res.status(200).json({
      reports: docs.map((d) => d.toSafeJSON()),
      pagination: { page: safePage, limit, totalItems, totalPages },
    });
  } catch {
    return res.status(500).json({ error: "Could not load disease scan history." });
  }
}

export async function getDiseaseReport(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findOwnedDocument(
      DiseaseDetection,
      req.params.id,
      req.user._id,
      res,
      "Report"
    );
    if (!doc) return;

    return res.status(200).json({ report: doc.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not load report details." });
  }
}

export async function getDiseaseReportImage(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findOwnedDocument(
      DiseaseDetection,
      req.params.id,
      req.user._id,
      res,
      "Report"
    );
    if (!doc) return;

    const fullPath = resolvePrivateDiseaseImagePath(doc.imagePath);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: "Report photo file not found." });
    }

    const ext = path.extname(fullPath).toLowerCase();
    const mime =
      ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";

    res.setHeader("Content-Type", mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    return res.sendFile(fullPath);
  } catch {
    return res.status(500).json({ error: "Could not load report photo." });
  }
}

export async function deleteDiseaseReport(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findOwnedDocument(
      DiseaseDetection,
      req.params.id,
      req.user._id,
      res,
      "Report"
    );
    if (!doc) return;

    const imageFilename = doc.imagePath;
    await DiseaseDetection.deleteOne({ _id: doc._id, farmerId: req.user._id });
    removePrivateDiseaseImageFile(imageFilename);

    return res.status(200).json({ deleted: true, id: doc._id.toString() });
  } catch {
    return res.status(500).json({ error: "Could not delete report." });
  }
}
