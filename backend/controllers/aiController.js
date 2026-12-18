import crypto from "crypto";
import {
  ChatHistory,
  CHAT_INPUT_METHODS,
  CHAT_LANGUAGES,
} from "../models/ChatHistory.js";
import Farm from "../models/Farm.js";
import { ensureDatabaseReady } from "../utils/ownership.js";
import { generateFarmingReply, GeminiServiceError } from "../services/geminiService.js";
import {
  fetchWeatherForCoordinates,
  getCachedWeatherEntry,
} from "../services/weatherService.js";

const MAX_MESSAGE_LENGTH = 1000;
const CONTEXT_MESSAGE_LIMIT = 10;
const DEFAULT_DAILY_LIMIT = 100;

function getDailyLimit() {
  const parsed = Number(process.env.AI_DAILY_LIMIT);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_DAILY_LIMIT;
}

function getStartOfUtcDay() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * POST /api/ai/chat
 * Validates input, checks daily user quota, loads last 10 messages for context,
 * calls Gemini, saves question + answer ONLY on success, and returns the answer.
 */
export async function postAiChat(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const rawMessage = req.body?.message;
    const message = typeof rawMessage === "string" ? rawMessage.trim() : "";

    if (!message) {
      return res.status(400).json({
        error: "Please type a farming question before sending.",
        errorCode: "VALIDATION_ERROR",
      });
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        error: `Message is too long. Please keep it within ${MAX_MESSAGE_LENGTH} characters.`,
        errorCode: "MESSAGE_TOO_LONG",
      });
    }

    const requestedLang = req.body?.language;
    const language =
      requestedLang === undefined
        ? req.user?.preferredLanguage || "en"
        : String(requestedLang).trim();

    if (!CHAT_LANGUAGES.includes(language)) {
      return res.status(400).json({
        error: "Language must be one of: te, hi, en.",
        errorCode: "VALIDATION_ERROR",
      });
    }

    const requestedMethod = req.body?.inputMethod;
    const inputMethod =
      requestedMethod === undefined ? "text" : String(requestedMethod).trim();

    if (!CHAT_INPUT_METHODS.includes(inputMethod)) {
      return res.status(400).json({
        error: "inputMethod must be text or voice.",
        errorCode: "VALIDATION_ERROR",
      });
    }

    let conversationId =
      typeof req.body?.conversationId === "string"
        ? req.body.conversationId.trim()
        : "";

    if (conversationId) {
      if (conversationId.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(conversationId)) {
        return res.status(400).json({
          error: "Invalid conversation ID.",
          errorCode: "VALIDATION_ERROR",
        });
      }

      // Ensure user cannot append to another user's conversationId
      const existingOtherUser = await ChatHistory.exists({
        conversationId,
        userId: { $ne: req.user._id },
      });
      if (existingOtherUser) {
        return res.status(403).json({
          error: "You do not have access to this conversation.",
          errorCode: "FORBIDDEN",
        });
      }
    } else {
      conversationId = crypto.randomUUID();
    }

    // Enforce per-user daily cap configured in AI_DAILY_LIMIT
    const dailyLimit = getDailyLimit();
    const todayStart = getStartOfUtcDay();
    const todaysUserQuestions = await ChatHistory.countDocuments({
      userId: req.user._id,
      role: "user",
      status: "sent",
      createdAt: { $gte: todayStart },
    });

    if (todaysUserQuestions >= dailyLimit) {
      return res.status(429).json({
        error: "Daily AI limit reached for today. Please try again tomorrow.",
        errorCode: "RATE_LIMIT",
      });
    }

    // Load last 10 messages of this user's conversation as context
    const recentDocs = await ChatHistory.find({
      userId: req.user._id,
      conversationId,
      status: "sent",
    })
      .sort({ createdAt: -1 })
      .limit(CONTEXT_MESSAGE_LIMIT)
      .select("role content -_id")
      .lean();

    const history = recentDocs.reverse();

    // Optional fresh weather context for farmers with a saved farm location
    let weatherContext = null;
    if (req.user?.role === "farmer") {
      try {
        const farm = await Farm.findOne({
          farmerId: req.user._id,
          latitude: { $ne: null },
          longitude: { $ne: null },
        })
          .sort({ createdAt: 1 })
          .lean();

        if (farm) {
          const cached = getCachedWeatherEntry(farm.latitude, farm.longitude);
          const weatherData =
            cached && cached.isFresh
              ? { ...cached.data, stale: false }
              : await fetchWeatherForCoordinates({
                  latitude: farm.latitude,
                  longitude: farm.longitude,
                  locationName: farm.location,
                });

          if (weatherData && !weatherData.stale) {
            weatherContext = {
              locationName: weatherData.locationName || farm.location,
              fetchedAt: weatherData.fetchedAt,
              current: weatherData.current,
              forecastDays: (weatherData.forecast || []).slice(0, 2),
            };
          }
        }
      } catch {
        // Weather context is strictly optional; never fail or invent weather data
        weatherContext = null;
      }
    }

    const answer = await generateFarmingReply({
      message,
      language,
      history,
      weatherContext,
    });

    const userMsgDoc = await ChatHistory.create({
      userId: req.user._id,
      conversationId,
      role: "user",
      content: message,
      language,
      inputMethod,
      status: "sent",
    });

    const assistantMsgDoc = await ChatHistory.create({
      userId: req.user._id,
      conversationId,
      role: "assistant",
      content: answer,
      language,
      inputMethod,
      status: "sent",
    });

    return res.status(200).json({
      conversationId,
      answer,
      language,
      userMessage: {
        id: userMsgDoc._id,
        role: userMsgDoc.role,
        content: userMsgDoc.content,
        language: userMsgDoc.language,
        inputMethod: userMsgDoc.inputMethod,
        createdAt: userMsgDoc.createdAt,
      },
      assistantMessage: {
        id: assistantMsgDoc._id,
        role: assistantMsgDoc.role,
        content: assistantMsgDoc.content,
        language: assistantMsgDoc.language,
        inputMethod: assistantMsgDoc.inputMethod,
        createdAt: assistantMsgDoc.createdAt,
      },
    });
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      return res.status(err.httpStatus).json({
        error: err.message,
        errorCode: err.code,
      });
    }
    console.error("[AiController] Unexpected chat error:", err?.name || "Error");
    return res.status(500).json({
      error: "Failed to process AI request.",
      errorCode: "AI_UNKNOWN_ERROR",
    });
  }
}

/**
 * GET /api/ai/conversations
 * Lists the authenticated user's conversations, paginated, newest first.
 */
export async function listAiConversations(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(30, Math.max(1, parseInt(req.query.limit, 10) || 15));
    const skip = (page - 1) * limit;

    const pipeline = [
      { $match: { userId: req.user._id, status: "sent" } },
      { $sort: { createdAt: 1 } },
      {
        $group: {
          _id: "$conversationId",
          firstUserContent: {
            $first: {
              $cond: [{ $eq: ["$role", "user"] }, "$content", null],
            },
          },
          firstContent: { $first: "$content" },
          lastUpdated: { $max: "$createdAt" },
          language: { $last: "$language" },
          messageCount: { $sum: 1 },
        },
      },
      { $sort: { lastUpdated: -1 } },
      {
        $facet: {
          items: [{ $skip: skip }, { $limit: limit }],
          total: [{ $count: "count" }],
        },
      },
    ];

    const [result] = await ChatHistory.aggregate(pipeline);
    const totalItems = result?.total?.[0]?.count || 0;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    const conversations = (result?.items || []).map((row) => {
      const rawTitle = (row.firstUserContent || row.firstContent || "").trim();
      const title = rawTitle.length > 80 ? `${rawTitle.slice(0, 77)}...` : rawTitle;
      return {
        conversationId: row._id,
        title,
        language: row.language,
        messageCount: row.messageCount,
        lastUpdated: row.lastUpdated,
      };
    });

    return res.json({
      conversations,
      page,
      totalPages,
      totalItems,
    });
  } catch (err) {
    console.error("[AiController] List conversations error:", err?.name || "Error");
    return res.status(500).json({ error: "Failed to load past chats." });
  }
}

/**
 * GET /api/ai/conversations/:id
 * Returns all messages in a conversation owned by the current user.
 */
export async function getAiConversation(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const conversationId = String(req.params.id || "").trim();
    if (!conversationId || conversationId.length > 100) {
      return res.status(400).json({ error: "Invalid conversation ID." });
    }

    const messages = await ChatHistory.find({
      userId: req.user._id,
      conversationId,
      status: "sent",
    })
      .sort({ createdAt: 1 })
      .select("_id role content language inputMethod status createdAt")
      .lean();

    if (messages.length === 0) {
      const existsForAnother = await ChatHistory.exists({ conversationId });
      if (existsForAnother) {
        return res.status(403).json({ error: "You do not have access to this conversation." });
      }
      return res.status(404).json({ error: "Conversation not found." });
    }

    return res.json({
      conversationId,
      messages: messages.map((m) => ({
        id: m._id,
        role: m.role,
        content: m.content,
        language: m.language,
        inputMethod: m.inputMethod,
        status: m.status,
        createdAt: m.createdAt,
      })),
    });
  } catch (err) {
    console.error("[AiController] Get conversation error:", err?.name || "Error");
    return res.status(500).json({ error: "Failed to load conversation." });
  }
}

/**
 * DELETE /api/ai/conversations/:id
 * Deletes a conversation owned by the current user.
 */
export async function deleteAiConversation(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const conversationId = String(req.params.id || "").trim();
    if (!conversationId || conversationId.length > 100) {
      return res.status(400).json({ error: "Invalid conversation ID." });
    }

    const result = await ChatHistory.deleteMany({
      userId: req.user._id,
      conversationId,
    });

    if (result.deletedCount === 0) {
      const existsForAnother = await ChatHistory.exists({ conversationId });
      if (existsForAnother) {
        return res.status(403).json({ error: "You do not have access to this conversation." });
      }
      return res.status(404).json({ error: "Conversation not found." });
    }

    return res.json({ message: "Conversation deleted." });
  } catch (err) {
    console.error("[AiController] Delete conversation error:", err?.name || "Error");
    return res.status(500).json({ error: "Failed to delete conversation." });
  }
}
