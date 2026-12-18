import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { buildNotificationMessage } from "./notificationTemplates.js";
import { sendSmsForNotification } from "./sms/index.js";

/**
 * Create an in-app notification in the recipient's preferred language and trigger SMS
 * if opted-in and configured. Failures are logged and NEVER thrown to callers.
 */
export async function notify(userId, type, params = {}, options = {}) {
  try {
    if (!userId || !type) return null;

    if (
      options.actorUserId &&
      options.actorUserId.toString() === userId.toString()
    ) {
      return null;
    }

    const recipient = await User.findById(userId).select(
      "name role preferredLanguage mobile smsNotifications"
    );
    if (!recipient || !["farmer", "buyer"].includes(recipient.role)) {
      return null;
    }

    const language = ["en", "te", "hi"].includes(recipient.preferredLanguage)
      ? recipient.preferredLanguage
      : "en";
    const link = options.link || "";

    // Anti-spam for chat messages: merge into existing unread message notification
    // for the same conversation instead of creating duplicate unread items.
    if (type === "new_message" && params.requestId) {
      const existingUnread = await Notification.findOne({
        userId: recipient._id,
        type: "new_message",
        "params.requestId": String(params.requestId),
        readAt: null,
      });

      if (existingUnread) {
        const nextCount = (existingUnread.params?.messageCount || 1) + 1;
        const mergedParams = {
          ...existingUnread.params,
          ...params,
          messageCount: nextCount,
        };
        existingUnread.params = mergedParams;
        existingUnread.language = language;
        existingUnread.message = buildNotificationMessage(
          "new_message",
          mergedParams,
          language
        );
        existingUnread.link = link || existingUnread.link;
        existingUnread.createdAt = new Date();
        await existingUnread.save();
        return existingUnread;
      }
    }

    const finalParams =
      type === "new_message"
        ? { ...params, messageCount: params.messageCount || 1 }
        : params;

    const messageText = buildNotificationMessage(type, finalParams, language);

    const notification = await Notification.create({
      userId: recipient._id,
      type,
      params: finalParams,
      message: messageText,
      language,
      link,
      readAt: null,
    });

    await sendSmsForNotification({
      user: recipient,
      notificationId: notification._id,
      type,
      text: messageText,
      meta: { params: finalParams },
    });

    return notification;
  } catch (err) {
    console.error(`[Notification] Failed to notify (${type}):`, err.message);
    return null;
  }
}
