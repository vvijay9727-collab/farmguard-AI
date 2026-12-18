import mongoose from "mongoose";

export const ALLOWED_NOTIFICATION_TYPES = [
  "new_purchase_request",
  "buyer_counter_offer",
  "buyer_cancelled_request",
  "farmer_accepted_request",
  "farmer_rejected_request",
  "farmer_counter_offer",
  "new_message",
  "order_status_changed",
  "collection_proposed",
  "collection_confirmed",
  "order_cancelled",
  "payment_marked_by_farmer",
  "harvest_reminder",
  "collection_reminder",
  "weather_alert",
  "requirement_response",
  "requirement_approved",
  "requirement_rejected",
];

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      required: true,
      enum: ALLOWED_NOTIFICATION_TYPES,
    },
    params: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    language: {
      type: String,
      enum: ["en", "te", "hi"],
      default: "en",
      required: true,
    },
    link: {
      type: String,
      trim: true,
      default: "",
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });

notificationSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    type: this.type,
    params: this.params || {},
    message: this.message,
    language: this.language,
    link: this.link || "",
    readAt: this.readAt,
    createdAt: this.createdAt,
  };
};

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;
