import mongoose from "mongoose";

const idempotencyRecordSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  key: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  method: {
    type: String,
    required: true,
  },
  path: {
    type: String,
    required: true,
  },
  statusCode: {
    type: Number,
    required: true,
  },
  responseBody: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 60 * 60 * 24, // 24-hour TTL index
  },
});

idempotencyRecordSchema.index({ userId: 1, key: 1, path: 1 }, { unique: true });

const IdempotencyRecord = mongoose.model(
  "IdempotencyRecord",
  idempotencyRecordSchema
);

export default IdempotencyRecord;
