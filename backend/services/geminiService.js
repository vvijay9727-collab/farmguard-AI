import { GoogleGenAI } from "@google/genai";
import {
  DISEASE_RESPONSE_JSON_SCHEMA,
  buildAiSystemInstruction,
  buildDiseaseDetectionInstruction,
} from "./aiPrompt.js";
import { validateAndSanitizeDiseaseOutput } from "../utils/diseaseValidation.js";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_TIMEOUT_MS = 35000;
const MAX_OUTPUT_TOKENS = 700;

export class GeminiServiceError extends Error {
  /**
   * @param {string} code
   * @param {number} httpStatus
   * @param {string} message
   */
  constructor(code, httpStatus, message) {
    super(message);
    this.name = "GeminiServiceError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function getApiKey() {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key || key === "your_google_gemini_api_key_here") {
    return "";
  }
  return key;
}

function extractResponseText(interaction) {
  if (!interaction) return "";
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.outputs)) {
    const parts = [];
    for (const block of interaction.outputs) {
      if (block?.type === "text" && typeof block.text === "string" && block.text.trim()) {
        parts.push(block.text.trim());
      } else if (Array.isArray(block?.content)) {
        for (const inner of block.content) {
          if (inner?.type === "text" && typeof inner.text === "string" && inner.text.trim()) {
            parts.push(inner.text.trim());
          }
        }
      }
    }
    if (parts.length > 0) {
      return parts.join("\n\n").trim();
    }
  }
  return "";
}

function mapGeminiError(err) {
  if (err instanceof GeminiServiceError) {
    return err;
  }

  const status = Number(err?.status || err?.statusCode || err?.code || 0);
  const bodyStr =
    typeof err?.body === "string"
      ? err.body
      : err?.body
        ? JSON.stringify(err.body)
        : "";
  const lower = `${err?.message || ""} ${bodyStr}`.toLowerCase();

  // Timeout errors
  if (
    err?.name === "AbortError" ||
    err?.name === "TimeoutError" ||
    lower.includes("local_timeout") ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    err?.code === "ETIMEDOUT"
  ) {
    return new GeminiServiceError(
      "AI_TIMEOUT",
      504,
      "The AI assistant took too long to respond. Please try again."
    );
  }

  // Quota / Rate Limit errors
  if (
    status === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests")
  ) {
    return new GeminiServiceError(
      "AI_QUOTA_EXCEEDED",
      429,
      "AI service limit reached right now. Please wait a moment and try again."
    );
  }

  // Invalid / Unauthorized API Key
  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("unauthenticated") ||
    lower.includes("permission_denied")
  ) {
    return new GeminiServiceError(
      "AI_INVALID_KEY",
      503,
      "AI service configuration is invalid. Please contact support."
    );
  }

  // Network / Connectivity failures
  if (
    err?.code === "ENOTFOUND" ||
    err?.code === "ECONNREFUSED" ||
    err?.code === "ECONNRESET" ||
    err?.code === "EAI_AGAIN" ||
    lower.includes("fetch failed") ||
    lower.includes("network") ||
    lower.includes("socket hang up") ||
    status === 503
  ) {
    return new GeminiServiceError(
      "AI_NETWORK_ERROR",
      503,
      "Could not reach the AI service right now. Please check your connection and try again."
    );
  }

  // Blocked or empty content
  if (lower.includes("blocked") || lower.includes("safety") || lower.includes("empty")) {
    return new GeminiServiceError(
      "AI_EMPTY_RESPONSE",
      502,
      "The AI could not generate a safe answer for this message. Please rephrase your farming question."
    );
  }

  return new GeminiServiceError(
    "AI_UNKNOWN_ERROR",
    502,
    "Something went wrong while getting an AI answer. Please try again."
  );
}

/**
 * Generates a farming assistant reply using the official @google/genai SDK.
 * Never logs or returns the API key, and never returns fake fallback answers.
 *
 * @param {object} opts
 * @param {string} opts.message
 * @param {"te"|"hi"|"en"} opts.language
 * @param {Array<{role: "user"|"assistant", content: string}>} [opts.history]
 * @param {object|null} [opts.weatherContext]
 * @returns {Promise<string>}
 */
export async function generateFarmingReply({
  message,
  language = "en",
  history = [],
  weatherContext = null,
}) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new GeminiServiceError(
      "AI_MISSING_KEY",
      503,
      "AI assistant is not configured on the server yet."
    );
  }

  const model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS) > 0
    ? Number(process.env.AI_TIMEOUT_MS)
    : DEFAULT_TIMEOUT_MS;

  const systemInstruction = buildAiSystemInstruction(language, weatherContext);

  // Build multi-turn Step[] from prior messages plus the new user question
  const steps = [];
  for (const item of history) {
    if (!item?.content || typeof item.content !== "string") continue;
    steps.push({
      type: item.role === "assistant" ? "model_output" : "user_input",
      content: [{ type: "text", text: item.content }],
    });
  }
  steps.push({
    type: "user_input",
    content: [{ type: "text", text: message }],
  });

  const ai = new GoogleGenAI({ apiKey });

  let timeoutHandle;
  try {
    const requestPromise = ai.interactions.create(
      {
        model,
        system_instruction: systemInstruction,
        input: steps,
        generation_config: {
          max_output_tokens: MAX_OUTPUT_TOKENS,
        },
      },
      { timeoutMs }
    );

    const timeoutPromise = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error("LOCAL_TIMEOUT"));
      }, timeoutMs);
    });

    const interaction = await Promise.race([requestPromise, timeoutPromise]);

    if (interaction?.status === "failed" || interaction?.status === "cancelled") {
      throw new GeminiServiceError(
        "AI_EMPTY_RESPONSE",
        502,
        "The AI could not complete this answer. Please try again."
      );
    }

    const answer = extractResponseText(interaction);
    if (!answer) {
      throw new GeminiServiceError(
        "AI_EMPTY_RESPONSE",
        502,
        "The AI returned an empty answer. Please try again."
      );
    }

    return answer;
  } catch (err) {
    const mapped = mapGeminiError(err);
    // Log strictly metadata and code — never log apiKey, env, or request headers.
    console.error(
      `[GeminiService] Request failed code=${mapped.code} status=${err?.status || err?.statusCode || "n/a"}`
    );
    throw mapped;
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

/**
 * Runs a single timed Gemini Interactions call (used cleanly by disease vision).
 */
async function callGeminiWithTimeout(ai, params, timeoutMs) {
  let timeoutHandle;
  try {
    const requestPromise = ai.interactions.create(params, { timeoutMs });
    const timeoutPromise = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error("LOCAL_TIMEOUT"));
      }, timeoutMs);
    });
    return await Promise.race([requestPromise, timeoutPromise]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

/**
 * Analyzes a plant photo with Gemini Vision + structured JSON output (`response_format`),
 * validates with Zod + safety filter, and retries ONCE on invalid JSON/schema output.
 */
export async function analyzeCropDiseaseImage({
  imageBuffer,
  mimeType,
  cropName = "",
  language = "en",
}) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new GeminiServiceError(
      "AI_MISSING_KEY",
      503,
      "AI service is not configured on the server yet."
    );
  }

  const model =
    (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const timeoutMs =
    Number(process.env.AI_TIMEOUT_MS) > 0
      ? Number(process.env.AI_TIMEOUT_MS)
      : DEFAULT_TIMEOUT_MS;

  const systemInstruction = buildDiseaseDetectionInstruction(language, cropName);
  const base64Data = imageBuffer.toString("base64");
  const ai = new GoogleGenAI({ apiKey });

  const basePromptText = cropName
    ? `Examine this ${cropName} plant photo carefully and return the structured JSON assessment.`
    : "Examine this plant photo carefully and return the structured JSON assessment.";

  try {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const promptText =
        attempt === 1
          ? basePromptText
          : `${basePromptText} IMPORTANT: Return strictly valid raw JSON matching the exact schema without markdown fences.`;

      const interaction = await callGeminiWithTimeout(
        ai,
        {
          model,
          system_instruction: systemInstruction,
          input: [
            { type: "text", text: promptText },
            { type: "image", data: base64Data, mime_type: mimeType },
          ],
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: DISEASE_RESPONSE_JSON_SCHEMA,
          },
          generation_config: {
            max_output_tokens: 900,
          },
        },
        timeoutMs
      );

      if (
        interaction?.status === "failed" ||
        interaction?.status === "cancelled"
      ) {
        throw new GeminiServiceError(
          "AI_EMPTY_RESPONSE",
          502,
          "The AI could not analyze this photo. Please try again."
        );
      }

      const rawText = extractResponseText(interaction);
      if (!rawText) {
        if (attempt === 1) continue;
        throw new GeminiServiceError(
          "AI_EMPTY_RESPONSE",
          502,
          "The AI returned an empty response. Please try again."
        );
      }

      const validated = validateAndSanitizeDiseaseOutput(rawText, language);
      if (validated.valid) {
        return { modelUsed: model, result: validated.data };
      }

      if (attempt === 2) {
        throw new GeminiServiceError(
          "AI_INVALID_OUTPUT",
          502,
          "The AI returned an unreadable format. Please try again with a clear photo."
        );
      }
    }

    throw new GeminiServiceError(
      "AI_INVALID_OUTPUT",
      502,
      "The AI could not return a valid structured assessment."
    );
  } catch (err) {
    const mapped = mapGeminiError(err);
    console.error(
      `[GeminiService] Disease scan failed code=${mapped.code} status=${err?.status || err?.statusCode || "n/a"}`
    );
    throw mapped;
  }
}
