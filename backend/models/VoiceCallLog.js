import mongoose from "mongoose";

const voiceCallLogSchema = new mongoose.Schema(
  {
    callId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    maskedCallerNumber: {
      type: String,
      required: true,
      trim: true,
    },
    duration: {
      type: Number,
      default: 0,
      min: 0,
    },
    outcome: {
      type: String,
      default: "in_progress",
    },
    errors: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    suppressReservedKeysWarning: true,
  }
);

const VoiceCallLog = mongoose.model("VoiceCallLog", voiceCallLogSchema);

export default VoiceCallLog;
