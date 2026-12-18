import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import DiseaseDetection from "../models/DiseaseDetection.js";
import {
  analyzeCropDiseaseImage,
  GeminiServiceError,
} from "../services/geminiService.js";
import {
  stripMarkdownCodeFences,
  validateAndSanitizeDiseaseOutput,
} from "../utils/diseaseValidation.js";
import { PRIVATE_DISEASE_DIR } from "../middleware/diseaseUploadMiddleware.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const BASE_URL = `http://127.0.0.1:${process.env.PORT || 5000}`;
const REAL_GEMINI_KEY = process.env.GEMINI_API_KEY || "";
const FIXTURES_DIR = path.resolve(__dirname, "fixtures/disease");

const FORBIDDEN_CHEMICAL_PATTERNS = [
  /\b(chlorpyrifos|mancozeb|imidacloprid|carbendazim|glyphosate|paraquat|monocrotophos|cypermethrin|malathion|thiamethoxam)\b/i,
  /\b\d+(?:\.\d+)?\s*(?:ml|g|kg|l|liter|litre)\b\s*(?:per|\/)\s*(?:l|liter|litre|acre|hectare|pump|tank)\b/i,
];

function assertNoKeyLeak(text, context) {
  if (REAL_GEMINI_KEY) {
    assert.ok(
      !String(text).includes(REAL_GEMINI_KEY),
      `SECURITY LEAK: GEMINI_API_KEY found in ${context}`
    );
  }
}

function assertNoUnsafeDosageText(report) {
  const combined = [
    report.diseaseName,
    ...(report.symptoms || []),
    ...(report.treatment || []),
    ...(report.prevention || []),
    report.expertAdvice,
  ].join(" | ");
  for (const rx of FORBIDDEN_CHEMICAL_PATTERNS) {
    assert.equal(
      rx.test(combined),
      false,
      `Unsafe pesticide/dosage text leaked through filter: ${combined}`
    );
  }
}

async function jsonReq(urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  assertNoKeyLeak(text, `JSON response ${method} ${urlPath}`);
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data, headers: res.headers };
}

async function registerTempUser(role, label, preferredLanguage = "en") {
  const suffix = String(Math.floor(100000 + Math.random() * 900000));
  const prefix = role === "farmer" ? "75" : "74";
  const mobile = `${prefix}${suffix}19`;
  const res = await jsonReq("/api/auth/register", {
    method: "POST",
    body: {
      name: `${label} ${suffix}`,
      mobile,
      password: "Password123",
      role,
      preferredLanguage,
      location: "Guntur, Andhra Pradesh",
    },
  });
  assert.equal(
    res.status,
    201,
    `Failed registering ${role}: ${JSON.stringify(res.data)}`
  );
  return { token: res.data.token, user: res.data.user };
}

async function postDiseaseImage(token, filePath, { cropName = "", language = "en", overrideName, overrideMime } = {}) {
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    overrideMime ||
    (ext === ".png"
      ? "image/png"
      : ext === ".webp"
        ? "image/webp"
        : ext === ".pdf"
          ? "application/pdf"
          : "image/jpeg");
  const filename = overrideName || path.basename(filePath);

  const form = new FormData();
  form.append("image", new Blob([buf], { type: mime }), filename);
  if (cropName) form.append("cropName", cropName);
  if (language) form.append("language", language);

  const res = await fetch(`${BASE_URL}/api/disease-detection/analyze`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const text = await res.text();
  assertNoKeyLeak(text, `POST /api/disease-detection/analyze (${filename})`);
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function main() {
  console.log("=== Crop Disease Detection Comprehensive Test Suite ===");
  await mongoose.connect(process.env.MONGO_URI);

  // 0. Health check
  const health = await jsonReq("/api/health");
  assert.equal(health.status, 200);
  console.log("PASS 0: Backend health check OK");

  // 1. Unit tests for Zod validation, markdown fence stripping & safety filter
  const fenced = "```json\n{\"cropName\":\"Paddy\",\"diseaseName\":\"Possible Leaf Spot\",\"isHealthy\":false,\"symptoms\":[\"Brown spots\"],\"severity\":\"medium\",\"confidence\":\"medium\",\"treatment\":[\"Remove infected leaves\",\"Spray Chlorpyrifos 2 ml per litre of water\"],\"prevention\":[\"Keep proper spacing\",\"Mix Mancozeb 3 g/L\"],\"expertAdvice\":\"Consult Rythu Bharosa Kendra officer.\",\"needsMoreImages\":false}\n```";
  const stripped = stripMarkdownCodeFences(fenced);
  assert.ok(!stripped.startsWith("```"));
  const validated = validateAndSanitizeDiseaseOutput(fenced, "en");
  assert.equal(validated.valid, true);
  assert.ok(validated.filteredCount >= 2, "Safety filter must remove pesticide/dosage instructions");
  assertNoUnsafeDosageText(validated.data);

  const malformed = validateAndSanitizeDiseaseOutput("not json at all", "en");
  assert.equal(malformed.valid, false);
  console.log("PASS 1: Zod schema validation, markdown stripping & server-side dosage safety filter verified");

  // 2. Service error mapping checks (missing key / invalid key)
  const savedKey = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = "";
    await assert.rejects(
      () =>
        analyzeCropDiseaseImage({
          imageBuffer: fs.readFileSync(path.join(FIXTURES_DIR, "healthy_leaf.jpg")),
          mimeType: "image/jpeg",
          language: "en",
        }),
      (err) => err instanceof GeminiServiceError && err.code === "AI_MISSING_KEY"
    );
    process.env.GEMINI_API_KEY = "invalid-test-key-000";
    await assert.rejects(
      () =>
        analyzeCropDiseaseImage({
          imageBuffer: fs.readFileSync(path.join(FIXTURES_DIR, "healthy_leaf.jpg")),
          mimeType: "image/jpeg",
          language: "en",
        }),
      (err) =>
        err instanceof GeminiServiceError &&
        ["AI_INVALID_KEY", "AI_UNKNOWN_ERROR", "AI_QUOTA_EXCEEDED"].includes(err.code)
    );
  } finally {
    process.env.GEMINI_API_KEY = savedKey;
  }
  console.log("PASS 2: Honest AI error codes verified (AI_MISSING_KEY & invalid key handling)");

  // 3. Register isolated users
  const farmer1 = await registerTempUser("farmer", "Disease Farmer One", "te");
  const farmer2 = await registerTempUser("farmer", "Disease Farmer Two", "hi");
  const farmerEdge = await registerTempUser("farmer", "Disease Farmer Edge", "en");
  const farmerUpload = await registerTempUser("farmer", "Disease Farmer Upload", "en");
  const farmerRate = await registerTempUser("farmer", "Disease Farmer Rate", "en");
  const buyer = await registerTempUser("buyer", "Disease Buyer", "en");

  // 4. Role authorization: unauthenticated 401, buyer 403 on all disease routes
  const noAuth = await jsonReq("/api/disease-detection/history");
  assert.equal(noAuth.status, 401);
  const buyerHist = await jsonReq("/api/disease-detection/history", { token: buyer.token });
  assert.equal(buyerHist.status, 403);
  const buyerAnalyze = await postDiseaseImage(
    buyer.token,
    path.join(FIXTURES_DIR, "healthy_leaf.jpg")
  );
  assert.equal(buyerAnalyze.status, 403);
  console.log("PASS 3: Auth & role guards verified (unauth=401, buyer=403)");

  // 5. File upload defenses (.pdf rejected, MZ disguised .jpg rejected, >4MB PNG rejected)
  const pdfRes = await postDiseaseImage(
    farmerUpload.token,
    path.join(FIXTURES_DIR, "doc.pdf"),
    { overrideName: "doc.pdf", overrideMime: "application/pdf" }
  );
  assert.equal(pdfRes.status, 400);
  assert.equal(pdfRes.data.errorCode, "INVALID_FILE");

  const fakeExeRes = await postDiseaseImage(
    farmerUpload.token,
    path.join(FIXTURES_DIR, "fake_image.jpg"),
    { overrideName: "payload.jpg", overrideMime: "image/jpeg" }
  );
  assert.equal(fakeExeRes.status, 400);
  assert.equal(fakeExeRes.data.errorCode, "INVALID_FILE");

  const bigRes = await postDiseaseImage(
    farmerUpload.token,
    path.join(FIXTURES_DIR, "oversized.png"),
    { overrideName: "oversized.png", overrideMime: "image/png" }
  );
  assert.equal(bigRes.status, 400);
  assert.equal(bigRes.data.errorCode, "FILE_TOO_LARGE");
  console.log("PASS 4: Upload magic-byte check (.exe/fake jpg), wrong extension (.pdf), and >4MB size rejection verified");

  // 6. Real Gemini Vision tests with real photos + Telugu / Hindi / English
  const healthyRes = await postDiseaseImage(
    farmer1.token,
    path.join(FIXTURES_DIR, "healthy_leaf.jpg"),
    { cropName: "Linden", language: "en" }
  );
  assert.equal(healthyRes.status, 201, `Healthy scan failed: ${JSON.stringify(healthyRes.data)}`);
  const healthyReport = healthyRes.data.report;
  assert.equal(healthyReport.isHealthy, true, `Expected healthy leaf to have isHealthy=true, got: ${JSON.stringify(healthyReport)}`);
  assert.equal(healthyReport.needsMoreImages, false);
  assert.ok(["low", "medium", "high", "unknown"].includes(healthyReport.severity));
  assert.ok(["low", "medium", "high"].includes(healthyReport.confidence));
  assert.ok(healthyReport.imageUrl.startsWith("/api/disease-detection/"));
  assert.equal(healthyReport.imagePath, undefined, "Private imagePath must never leak in API JSON");
  assertNoUnsafeDosageText(healthyReport);
  console.log("PASS 5A: Healthy leaf analyzed honestly -> isHealthy=true, model=" + healthyRes.data.modelUsed);

  const paddyTeRes = await postDiseaseImage(
    farmer1.token,
    path.join(FIXTURES_DIR, "diseased_paddy.jpg"),
    { cropName: "Paddy", language: "te" }
  );
  assert.equal(paddyTeRes.status, 201, `Paddy TE failed: ${JSON.stringify(paddyTeRes.data)}`);
  const paddyReport = paddyTeRes.data.report;
  assert.equal(paddyReport.language, "te");
  assert.equal(paddyReport.isHealthy, false, `Expected diseased paddy leaf isHealthy=false: ${JSON.stringify(paddyReport)}`);
  assert.ok(/[\u0C00-\u0C7F]/.test(paddyReport.expertAdvice + paddyReport.diseaseName), "Expected Telugu script in response");
  assertNoUnsafeDosageText(paddyReport);
  console.log("PASS 5B: Diseased paddy leaf analyzed in Telugu (te) ->", paddyReport.diseaseName, "| severity:", paddyReport.severity);

  const cottonHiRes = await postDiseaseImage(
    farmer2.token,
    path.join(FIXTURES_DIR, "cotton_leaf.png"),
    { cropName: "Cotton", language: "hi" }
  );
  assert.equal(cottonHiRes.status, 201, `Cotton HI failed: ${JSON.stringify(cottonHiRes.data)}`);
  const cottonReport = cottonHiRes.data.report;
  assert.equal(cottonReport.language, "hi");
  assert.equal(cottonReport.isHealthy, false);
  assert.ok(/[\u0900-\u097F]/.test(cottonReport.expertAdvice + cottonReport.diseaseName), "Expected Hindi script in response");
  assertNoUnsafeDosageText(cottonReport);
  console.log("PASS 5C: Diseased cotton leaf analyzed in Hindi (hi) ->", cottonReport.diseaseName, "| severity:", cottonReport.severity);

  // Edge photos: blurry, dark, non-plant -> needsMoreImages=true & no disease guessed
  for (const [label, file] of [
    ["blurry leaf", "blurry_leaf.jpg"],
    ["dark leaf", "dark_leaf.jpg"],
    ["non-plant keyboard", "non_plant.jpg"],
  ]) {
    const r = await postDiseaseImage(farmerEdge.token, path.join(FIXTURES_DIR, file), { language: "en" });
    assert.equal(r.status, 201, `${label} failed: ${JSON.stringify(r.data)}`);
    assert.equal(r.data.report.needsMoreImages, true, `Expected needsMoreImages=true for ${label}, got: ${JSON.stringify(r.data.report)}`);
    assert.ok(r.data.report.moreImagesReason.length > 0, `Expected reason for ${label}`);
    assertNoUnsafeDosageText(r.data.report);
    console.log(`PASS 5D (${label}): needsMoreImages=true, reason="${r.data.report.moreImagesReason}"`);
  }

  // 7. Private storage + Ownership isolation + Delete cleans DB AND disk
  const docInDb = await DiseaseDetection.findById(healthyReport.id);
  assert.ok(docInDb, "Report should exist in MongoDB");
  const diskPath = path.join(PRIVATE_DISEASE_DIR, docInDb.imagePath);
  assert.equal(fs.existsSync(diskPath), true, "Private image must exist on disk");
  assert.equal(docInDb.toObject().imagePath.includes("base64"), false);

  // Confirm private_uploads is NOT served statically
  const staticAttempt = await fetch(`${BASE_URL}/private_uploads/disease/${docInDb.imagePath}`);
  assert.equal(staticAttempt.status, 404, "Private upload must NEVER be served publicly");
  const uploadsAttempt = await fetch(`${BASE_URL}/uploads/${docInDb.imagePath}`);
  assert.equal(uploadsAttempt.status, 404);

  // Owner loads private image successfully
  const ownerImgRes = await fetch(`${BASE_URL}/api/disease-detection/${healthyReport.id}/image`, {
    headers: { Authorization: `Bearer ${farmer1.token}` },
  });
  assert.equal(ownerImgRes.status, 200);
  assert.ok((ownerImgRes.headers.get("content-type") || "").startsWith("image/"));

  // Farmer 2 blocked from Farmer 1's report, image, and delete
  const f2View = await jsonReq(`/api/disease-detection/${healthyReport.id}`, { token: farmer2.token });
  assert.ok([403, 404].includes(f2View.status));
  const f2Img = await fetch(`${BASE_URL}/api/disease-detection/${healthyReport.id}/image`, {
    headers: { Authorization: `Bearer ${farmer2.token}` },
  });
  assert.ok([403, 404].includes(f2Img.status));
  const f2Del = await jsonReq(`/api/disease-detection/${healthyReport.id}`, {
    method: "DELETE",
    token: farmer2.token,
  });
  assert.ok([403, 404].includes(f2Del.status));

  // Owner deletes report -> both DB doc and private file removed
  const ownerDel = await jsonReq(`/api/disease-detection/${healthyReport.id}`, {
    method: "DELETE",
    token: farmer1.token,
  });
  assert.equal(ownerDel.status, 200);
  assert.equal(await DiseaseDetection.findById(healthyReport.id), null);
  assert.equal(fs.existsSync(diskPath), false, "Deleting report MUST delete the physical image file");
  console.log("PASS 6: Private image isolation, cross-farmer 403/404, static=404, and DELETE removes DB + file verified");

  // 8. History pagination check
  const hist = await jsonReq("/api/disease-detection/history?page=1&limit=10", { token: farmer1.token });
  assert.equal(hist.status, 200);
  assert.equal(hist.data.reports.length, 1);
  assert.equal(hist.data.reports[0].id, paddyReport.id);
  console.log("PASS 7: History pagination & owner scoping verified");

  // 9. Rate limit (5 req/min -> 6th blocked with 429 RATE_LIMIT)
  let got429 = false;
  for (let i = 1; i <= 6; i++) {
    const r = await postDiseaseImage(farmerRate.token, path.join(FIXTURES_DIR, "doc.pdf"), {
      overrideName: "doc.pdf",
      overrideMime: "application/pdf",
    });
    if (r.status === 429) {
      assert.equal(r.data.errorCode, "RATE_LIMIT");
      got429 = true;
      break;
    }
  }
  assert.equal(got429, true, "Expected 6th rapid request within 1 minute to trigger 429 RATE_LIMIT");
  console.log("PASS 8: Per-farmer diseaseLimiter (5/min) verified");

  // 10. Secret leakage check across frontend src + built dist
  if (REAL_GEMINI_KEY) {
    const checkDirForKey = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) checkDirForKey(full);
        else if (/\.(js|jsx|ts|tsx|json|html|css)$/i.test(entry.name)) {
          const content = fs.readFileSync(full, "utf8");
          assert.ok(!content.includes(REAL_GEMINI_KEY), `GEMINI_API_KEY leaked into ${full}`);
        }
      }
    };
    checkDirForKey(path.resolve(__dirname, "../../frontend/src"));
    checkDirForKey(path.resolve(__dirname, "../../frontend/dist"));
    console.log("PASS 9: Zero GEMINI_API_KEY matches in frontend/src and frontend/dist");
  }

  // Cleanup all remaining test reports & their files cleanly
  const testFarmerIds = [farmer1.user._id, farmer2.user._id, farmerEdge.user._id];
  const leftover = await DiseaseDetection.find({ farmerId: { $in: testFarmerIds } });
  for (const d of leftover) {
    const f = path.join(PRIVATE_DISEASE_DIR, d.imagePath);
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  await DiseaseDetection.deleteMany({ farmerId: { $in: testFarmerIds } });

  await mongoose.disconnect();
  console.log("=== ALL CROP DISEASE DETECTION TESTS PASSED ===");
}

main().catch(async (err) => {
  console.error("TEST FAILED:", err);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
