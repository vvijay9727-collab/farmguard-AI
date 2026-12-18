import { z } from "zod";

const SAFE_FALLBACK_GUIDANCE = {
  en: "For any spray or chemical choice and safe dose, ask your local agriculture officer (KVK/RBK) or licensed dealer and follow label rules.",
  te: "ఏదైనా మందు లేదా మోతాదు కోసం మీ దగ్గర్లోని వ్యవసాయ అధికారి (RBK/KVK) లేదా లైసెన్స్ పొందిన డీలర్‌ను అడిగి లేబుల్ నియమాలు పాటించండి.",
  hi: "किसी भी दवा या मात्रा के लिए अपने नजदीकी कृषि अधिकारी (KVK/RBK) या लाइसेंस वाले विक्रेता से पूछें और लेबल नियमों का पालन करें।",
};

const DISEASE_SCHEMA = z.object({
  cropName: z.string().trim().min(1).max(120),
  diseaseName: z.string().trim().max(160).default(""),
  isHealthy: z.boolean(),
  symptoms: z.array(z.string().trim().min(1).max(260)).max(10).default([]),
  severity: z.enum(["low", "medium", "high", "unknown"]),
  confidence: z.enum(["low", "medium", "high"]),
  treatment: z.array(z.string().trim().min(1).max(320)).max(10).default([]),
  prevention: z.array(z.string().trim().min(1).max(320)).max(10).default([]),
  expertAdvice: z.string().trim().min(1).max(600),
  needsMoreImages: z.boolean(),
  moreImagesReason: z.string().trim().max(350).optional().default(""),
});

// Detects restricted pesticide/chemical names, dosages (ml/g/kg per litre/acre), or mix/spray instructions.
const UNSAFE_CHEMICAL_DOSAGE_REGEX =
  /\b(chlorpyrifos|imidacloprid|glyphosate|mancozeb|carbendazim|monocrotophos|paraquat|endosulfan|malathion|cypermethrin|fipronil|thiamethoxam|acetamiprid|profenofos|propiconazole|azoxystrobin|hexaconazole|copper\s+oxychloride|bavistin|roundup|confidor|coragen|tilt)\b|\b\d+(?:\.\d+)?\s*(?:ml|g|gm|grams?|mg|kg|l|litres?|liters?)\s*(?:\/|per|in)\s*(?:l|litre|liter|water|acre|hectare|tank)\b|\b(?:mix|dissolve)\s+\d+(?:\.\d+)?\s*(?:ml|g|gm|kg|spoons?)\b|\bspray\s+(?:[A-Z][a-z]+|\d+(?:\.\d+)?\s*(?:ml|g|gm))\b/i;

function sanitizeDiseaseTextField(text, lang, auditHits) {
  if (!text || typeof text !== "string") return "";
  const cleaned = text.replace(/[<>]/g, "").trim();
  if (!cleaned) return "";

  if (UNSAFE_CHEMICAL_DOSAGE_REGEX.test(cleaned)) {
    auditHits.push(cleaned.slice(0, 80));
    return SAFE_FALLBACK_GUIDANCE[lang] || SAFE_FALLBACK_GUIDANCE.en;
  }
  return cleaned;
}

export function stripMarkdownCodeFences(rawText) {
  let str = String(rawText || "").trim();
  if (str.startsWith("```")) {
    str = str.replace(/^```(?:json|JSON)?\s*\r?\n?/, "").replace(/\r?\n?```\s*$/, "");
  }
  return str.trim();
}

/**
 * Parses, Zod-validates, normalizes consistency, and filters out any pesticide names/dosages.
 * Returns { valid: true, data } or { valid: false, reason }.
 */
export function validateAndSanitizeDiseaseOutput(rawText, language = "en") {
  const lang = ["te", "hi", "en"].includes(language) ? language : "en";
  const jsonText = stripMarkdownCodeFences(rawText);

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { valid: false, reason: "Response was not valid JSON." };
  }

  const checked = DISEASE_SCHEMA.safeParse(parsed);
  if (!checked.success) {
    return {
      valid: false,
      reason: checked.error.issues[0]?.message || "Schema validation failed.",
    };
  }

  const val = checked.data;
  const auditHits = [];

  const filterList = (items = []) => {
    const out = [];
    let replacedCount = 0;
    for (const entry of items) {
      const safe = sanitizeDiseaseTextField(entry, lang, auditHits);
      if (!safe) continue;
      if (safe === SAFE_FALLBACK_GUIDANCE[lang] || safe === SAFE_FALLBACK_GUIDANCE.en) {
        if (replacedCount === 0) {
          out.push(safe);
        }
        replacedCount += 1;
      } else {
        out.push(safe);
      }
    }
    return out;
  };

  let diseaseName = sanitizeDiseaseTextField(val.diseaseName, lang, auditHits);
  let isHealthy = val.isHealthy;
  let severity = val.severity;
  let needsMoreImages = val.needsMoreImages;
  let moreImagesReason = sanitizeDiseaseTextField(val.moreImagesReason, lang, auditHits);

  if (needsMoreImages) {
    diseaseName = "";
    isHealthy = false;
    severity = "unknown";
    if (!moreImagesReason) {
      moreImagesReason =
        lang === "te"
          ? "ఆకు స్పష్టంగా వెలుతురులో కనిపించే కొత్త ఫోటో తీయండి."
          : lang === "hi"
            ? "कृपया साफ रोशनी में पत्ती की स्पष्ट फोटो दोबारा लें।"
            : "Please take a clearer photo of the leaf in good daylight.";
    }
  } else if (isHealthy) {
    diseaseName = "";
    needsMoreImages = false;
  }

  const result = {
    cropName: sanitizeDiseaseTextField(val.cropName, lang, auditHits) || "Plant",
    diseaseName,
    isHealthy,
    symptoms: filterList(val.symptoms),
    severity,
    confidence: val.confidence,
    treatment: filterList(val.treatment),
    prevention: filterList(val.prevention),
    expertAdvice:
      sanitizeDiseaseTextField(val.expertAdvice, lang, auditHits) ||
      SAFE_FALLBACK_GUIDANCE[lang] ||
      SAFE_FALLBACK_GUIDANCE.en,
    needsMoreImages,
    moreImagesReason,
  };

  if (auditHits.length > 0) {
    console.warn(
      `[DiseaseSafetyFilter] Removed/replaced ${auditHits.length} chemical/dosage pattern(s) before saving.`
    );
  }

  return { valid: true, data: result, filteredCount: auditHits.length };
}
