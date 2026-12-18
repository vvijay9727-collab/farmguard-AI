import mongoose from "mongoose";
import Message from "../models/Message.js";
import PurchaseRequest from "../models/PurchaseRequest.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import { ensureDatabaseReady } from "../utils/ownership.js";
import { notify } from "../services/notificationService.js";

const MESSAGE_POPULATE = [
  { path: "senderId", select: "name role" },
  { path: "receiverId", select: "name role" },
];

/**
 * Strip HTML angle brackets and ASCII control chars (except newline/tab)
 * while keeping Telugu, Hindi, English text intact.
 */
function sanitizeMessageContent(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim();
}

/**
 * Resolve conversation context from either a purchaseRequestId or an orderId,
 * verifying that the current user is the farmer or buyer on that transaction.
 */
async function resolveConversationContext({ purchaseRequestId, orderId }, user, res) {
  let requestDoc = null;
  let resolvedOrderId = null;

  if (orderId) {
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      res.status(404).json({ error: "Order conversation not found." });
      return null;
    }
    const order = await Order.findById(orderId);
    if (!order) {
      res.status(404).json({ error: "Order conversation not found." });
      return null;
    }
    requestDoc = await PurchaseRequest.findById(order.purchaseRequestId);
    resolvedOrderId = order._id;
  } else if (purchaseRequestId) {
    if (!mongoose.Types.ObjectId.isValid(purchaseRequestId)) {
      res.status(404).json({ error: "Conversation not found." });
      return null;
    }
    requestDoc = await PurchaseRequest.findById(purchaseRequestId);
    resolvedOrderId = requestDoc?.orderId || null;
  } else {
    res.status(400).json({ error: "Purchase request ID or order ID is required." });
    return null;
  }

  if (!requestDoc) {
    res.status(404).json({ error: "Conversation not found." });
    return null;
  }

  const uid = user._id.toString();
  const buyerId = requestDoc.buyerId.toString();
  const farmerId = requestDoc.farmerId.toString();

  if (uid !== buyerId && uid !== farmerId) {
    res.status(403).json({
      error: "You do not have permission to access this conversation.",
    });
    return null;
  }

  const receiverId =
    uid === farmerId ? requestDoc.buyerId : requestDoc.farmerId;

  return {
    requestDoc,
    purchaseRequestId: requestDoc._id,
    orderId: resolvedOrderId,
    receiverId,
  };
}

export async function sendMessage(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const rawContent = typeof req.body?.content === "string" ? req.body.content : "";
  const sanitized = sanitizeMessageContent(rawContent);

  if (!sanitized) {
    return res.status(400).json({ error: "Message cannot be empty." });
  }
  if (sanitized.length > 1000) {
    return res.status(400).json({
      error: "Message cannot exceed 1000 characters.",
    });
  }

  try {
    const context = await resolveConversationContext(
      {
        purchaseRequestId: req.body?.purchaseRequestId,
        orderId: req.body?.orderId,
      },
      req.user,
      res
    );
    if (!context) return;

    const message = await Message.create({
      senderId: req.user._id,
      receiverId: context.receiverId,
      purchaseRequestId: context.purchaseRequestId,
      orderId: context.orderId,
      content: sanitized,
    });
    await message.populate(MESSAGE_POPULATE);

    const productDoc = await Product.findById(
      context.requestDoc.productId
    ).select("productName");
    const receiverRole = req.user.role === "farmer" ? "buyer" : "farmer";

    await notify(
      context.receiverId,
      "new_message",
      {
        requestId: context.purchaseRequestId.toString(),
        orderId: context.orderId ? context.orderId.toString() : null,
        productName: productDoc?.productName || "",
      },
      {
        actorUserId: req.user._id,
        link: `/${receiverRole}/messages`,
      }
    );

    return res.status(201).json({ message: message.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not send message." });
  }
}

export async function listConversationMessages(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const targetId = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(targetId)) {
    return res.status(404).json({ error: "Conversation not found." });
  }

  let page = 1;
  if (req.query.page !== undefined && String(req.query.page).trim() !== "") {
    const parsedPage = Number(req.query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      return res.status(400).json({ error: "Invalid page number." });
    }
    page = parsedPage;
  }

  let limit = 30;
  if (req.query.limit !== undefined && String(req.query.limit).trim() !== "") {
    const parsedLimit = Number(req.query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      return res.status(400).json({ error: "Limit must be between 1 and 50." });
    }
    limit = parsedLimit;
  }

  try {
    // Allow resolving either by purchaseRequestId or by orderId
    const maybeRequest = await PurchaseRequest.findById(targetId);
    const context = maybeRequest
      ? await resolveConversationContext(
          { purchaseRequestId: targetId },
          req.user,
          res
        )
      : await resolveConversationContext({ orderId: targetId }, req.user, res);

    if (!context) return;

    const filter = { purchaseRequestId: context.purchaseRequestId };
    const totalItems = await Message.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);
    const skip = (safePage - 1) * limit;

    const messages = await Message.find(filter)
      .populate(MESSAGE_POPULATE)
      .sort({ createdAt: 1 }) // Oldest first
      .skip(skip)
      .limit(limit);

    return res.status(200).json({
      messages: messages.map((m) => m.toSafeJSON()),
      purchaseRequestId: context.purchaseRequestId.toString(),
      orderId: context.orderId ? context.orderId.toString() : null,
      pagination: {
        page: safePage,
        limit,
        totalItems,
        totalPages,
      },
    });
  } catch {
    return res.status(500).json({ error: "Could not load messages." });
  }
}

export async function markConversationRead(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const targetId = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(targetId)) {
    return res.status(404).json({ error: "Conversation not found." });
  }

  try {
    const maybeRequest = await PurchaseRequest.findById(targetId);
    const context = maybeRequest
      ? await resolveConversationContext(
          { purchaseRequestId: targetId },
          req.user,
          res
        )
      : await resolveConversationContext({ orderId: targetId }, req.user, res);

    if (!context) return;

    const result = await Message.updateMany(
      {
        purchaseRequestId: context.purchaseRequestId,
        receiverId: req.user._id,
        readAt: null,
      },
      {
        $set: { readAt: new Date() },
      }
    );

    return res.status(200).json({
      markedCount: result.modifiedCount || 0,
    });
  } catch {
    return res.status(500).json({ error: "Could not mark messages as read." });
  }
}

export async function listMyConversations(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const roleFilter =
      req.user.role === "farmer"
        ? { farmerId: req.user._id }
        : { buyerId: req.user._id };

    const requests = await PurchaseRequest.find(roleFilter)
      .populate([
        { path: "buyerId", select: "name location buyerType" },
        { path: "farmerId", select: "name location" },
        { path: "productId", select: "productName images unit" },
      ])
      .sort({ updatedAt: -1 });

    if (requests.length === 0) {
      return res.status(200).json({
        conversations: [],
        totalUnreadCount: 0,
      });
    }

    const reqIds = requests.map((r) => r._id);

    // Aggregate last message and unread counts per purchaseRequestId in two fast queries
    const [lastMessages, unreadCounts] = await Promise.all([
      Message.aggregate([
        { $match: { purchaseRequestId: { $in: reqIds } } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: "$purchaseRequestId",
            content: { $first: "$content" },
            senderId: { $first: "$senderId" },
            createdAt: { $first: "$createdAt" },
          },
        },
      ]),
      Message.aggregate([
        {
          $match: {
            purchaseRequestId: { $in: reqIds },
            receiverId: req.user._id,
            readAt: null,
          },
        },
        {
          $group: {
            _id: "$purchaseRequestId",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const lastMap = new Map(lastMessages.map((item) => [item._id.toString(), item]));
    const unreadMap = new Map(
      unreadCounts.map((item) => [item._id.toString(), item.count])
    );

    let totalUnreadCount = 0;

    const conversations = requests.map((r) => {
      const id = r._id.toString();
      const last = lastMap.get(id);
      const unreadCount = unreadMap.get(id) || 0;
      totalUnreadCount += unreadCount;

      const otherParty =
        req.user.role === "farmer"
          ? {
              id: r.buyerId?._id?.toString?.() || null,
              name: r.buyerId?.name || "",
              location: r.buyerId?.location || "",
              role: "buyer",
            }
          : {
              id: r.farmerId?._id?.toString?.() || null,
              name: r.farmerId?.name || "",
              location: r.farmerId?.location || "",
              role: "farmer",
            };

      return {
        purchaseRequestId: id,
        orderId: r.orderId ? r.orderId.toString() : null,
        requestStatus: r.status,
        product: {
          id: r.productId?._id?.toString?.() || null,
          productName: r.productId?.productName || "",
          firstImage:
            Array.isArray(r.productId?.images) && r.productId.images.length > 0
              ? r.productId.images[0]
              : null,
        },
        otherParty,
        lastMessage: last
          ? {
              content: last.content,
              senderId: last.senderId.toString(),
              createdAt: last.createdAt,
            }
          : null,
        unreadCount,
        sortAt: last?.createdAt || r.updatedAt,
      };
    });

    conversations.sort(
      (a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime()
    );

    return res.status(200).json({
      conversations,
      totalUnreadCount,
    });
  } catch {
    return res.status(500).json({ error: "Could not load conversations." });
  }
}
