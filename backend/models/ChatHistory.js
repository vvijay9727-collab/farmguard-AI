import mongoose from "mongoose";

export const CHAT_ROLES = ["user", "assistant"];
export const CHAT_LANGUAGES = ["te", "hi", "en"];
export const CHAT_INPUT_METHODS = ["text", "voice"];
export const CHAT_MESSAGE_STATUSES = ["sent", "failed"];

const chatHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    conversationId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    role: {
      type: String,
      enum: CHAT_ROLES,
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 10000,
    },
    language: {
      type: String,
      enum: CHAT_LANGUAGES,
      required: true,
      default: "en",
    },
    inputMethod: {
      type: String,
      enum: CHAT_INPUT_METHODS,
      required: true,
      default: "text",
    },
    status: {
      type: String,
      enum: CHAT_MESSAGE_STATUSES,
      default: "sent",
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

chatHistorySchema.index({ userId: 1, conversationId: 1, createdAt: 1 });
chatHistorySchema.index({ userId: 1, createdAt: -1 });

export const ChatHistory = mongoose.model("ChatHistory", chatHistorySchema);
