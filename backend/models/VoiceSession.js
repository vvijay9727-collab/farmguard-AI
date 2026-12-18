import mongoose from "mongoose";

const voiceSessionSchema = new mongoose.Schema(
  {
    callId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    maskedCallerNumber: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    language: {
      type: String,
      enum: ["te", "en", "hi"],
      default: "te",
    },
    state: {
      type: String,
      required: true,
      default: "GREETING_LANG",
    },
    // Sanitized draft state only (NO PINs, NO raw full numbers, NO audio).
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    silenceStrikes: {
      type: Number,
      default: 0,
    },
    invalidStrikes: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["active", "completed", "failed", "ended"],
      default: "active",
    },
    version: {
      type: Number,
      default: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

voiceSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const VoiceSession = mongoose.model("VoiceSession", voiceSessionSchema);

export default VoiceSession;
