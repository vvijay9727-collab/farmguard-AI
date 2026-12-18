import mongoose from "mongoose";

export const ALLOWED_SMS_STATUSES = [
  "not_configured",
  "queued",
  "sent",
  "delivered",
  "failed",
];

const smsLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    notificationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Notification",
      default: null,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    provider: {
      type: String,
      required: true,
      default: "none",
    },
    status: {
      type: String,
      required: true,
      enum: ALLOWED_SMS_STATUSES,
      default: "not_configured",
    },
    providerMessageId: {
      type: String,
      default: null,
      index: true,
    },
    error: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const SmsLog = mongoose.model("SmsLog", smsLogSchema);

export default SmsLog;
