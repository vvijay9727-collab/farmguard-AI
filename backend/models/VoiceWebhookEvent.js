import mongoose from "mongoose";

const voiceWebhookEventSchema = new mongoose.Schema(
  {
    eventKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    callId: {
      type: String,
      required: true,
      trim: true,
    },
    step: {
      type: String,
      required: true,
      trim: true,
    },
    responsePayload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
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

voiceWebhookEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const VoiceWebhookEvent = mongoose.model(
  "VoiceWebhookEvent",
  voiceWebhookEventSchema
);

export default VoiceWebhookEvent;
