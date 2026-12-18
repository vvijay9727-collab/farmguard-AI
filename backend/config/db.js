import mongoose from "mongoose";

/**
 * Connect to MongoDB using the MONGO_URI environment variable.
 * Keeps the server running if MongoDB is not configured or unreachable yet,
 * and reports the real connection status through /api/health.
 */
export async function connectDB() {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    console.warn(
      "[DB] MONGO_URI is not set in .env. Skipping MongoDB connection."
    );
    return false;
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 3000,
    });
    try {
      const ordersColl = conn.connection.db.collection("orders");
      const existingIndexes = await ordersColl.indexes();
      const legacyIdx = existingIndexes.find(
        (idx) => idx.name === "purchaseRequestId_1" && !idx.partialFilterExpression
      );
      if (legacyIdx) {
        await ordersColl.dropIndex("purchaseRequestId_1");
      }
      const { default: Order } = await import("../models/Order.js");
      await Order.syncIndexes();
      const { default: User } = await import("../models/User.js");
      await User.syncIndexes();
      const { normalizePhoneE164 } = await import("../utils/phoneNormalizer.js");
      const usersNeedingNorm = await User.find({
        $or: [{ phoneNormalized: { $exists: false } }, { phoneNormalized: null }, { phoneNormalized: "" }],
      }).select("_id mobile");
      for (const u of usersNeedingNorm) {
        const norm = normalizePhoneE164(u.mobile);
        if (norm) {
          await User.updateOne({ _id: u._id }, { $set: { phoneNormalized: norm } }).catch(() => {});
        }
      }
    } catch {
      // Safe no-op if orders collection does not exist yet
    }
    console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
    return true;
  } catch (error) {
    console.warn(
      `[DB] Could not connect to MongoDB (${error.message}). Server will keep running with database disconnected.`
    );
    return false;
  }
}

export function getDatabaseStatus() {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  return states[mongoose.connection.readyState] || "unknown";
}
