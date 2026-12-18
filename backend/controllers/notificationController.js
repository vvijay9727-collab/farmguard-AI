import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import { ensureDatabaseReady } from "../utils/ownership.js";
import { getSmsStatusInfo } from "../services/sms/index.js";

export async function listMyNotifications(req, res) {
  if (!ensureDatabaseReady(res)) return;

  let page = 1;
  if (req.query.page !== undefined && String(req.query.page).trim() !== "") {
    const parsedPage = Number(req.query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      return res.status(400).json({ error: "Invalid page number." });
    }
    page = parsedPage;
  }

  let limit = 15;
  if (req.query.limit !== undefined && String(req.query.limit).trim() !== "") {
    const parsedLimit = Number(req.query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      return res.status(400).json({ error: "Limit must be between 1 and 50." });
    }
    limit = parsedLimit;
  }

  try {
    const filter = { userId: req.user._id };
    if (req.query.unreadOnly === "true") {
      filter.readAt = null;
    }

    const [totalItems, unreadCount] = await Promise.all([
      Notification.countDocuments(filter),
      Notification.countDocuments({ userId: req.user._id, readAt: null }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);
    const skip = (safePage - 1) * limit;

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    return res.status(200).json({
      notifications: notifications.map((n) => n.toSafeJSON()),
      unreadCount,
      pagination: {
        page: safePage,
        limit,
        totalItems,
        totalPages,
      },
    });
  } catch {
    return res.status(500).json({ error: "Could not load notifications." });
  }
}

export async function getUnreadNotificationCount(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      readAt: null,
    });
    return res.status(200).json({ unreadCount });
  } catch {
    return res.status(500).json({ error: "Could not check unread notifications." });
  }
}

export async function markNotificationAsRead(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: "Notification not found." });
  }

  try {
    const notification = await Notification.findById(id);
    if (!notification) {
      return res.status(404).json({ error: "Notification not found." });
    }

    if (notification.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: "You do not have permission to modify this notification.",
      });
    }

    if (!notification.readAt) {
      notification.readAt = new Date();
      await notification.save();
    }

    return res.status(200).json({ notification: notification.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not mark notification as read." });
  }
}

export async function markAllNotificationsAsRead(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    return res.status(200).json({
      markedCount: result.modifiedCount || 0,
      unreadCount: 0,
    });
  } catch {
    return res.status(500).json({ error: "Could not mark notifications as read." });
  }
}

export function getSmsConfigurationStatus(_req, res) {
  return res.status(200).json(getSmsStatusInfo());
}
