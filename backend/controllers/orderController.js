import mongoose from "mongoose";
import Order, {
  ALLOWED_COLLECTION_METHODS,
  ALLOWED_ORDER_STATUSES,
  FORWARD_ORDER_PROGRESSION,
} from "../models/Order.js";
import Product from "../models/Product.js";
import { ensureDatabaseReady } from "../utils/ownership.js";
import { notify } from "../services/notificationService.js";
import { proposeOrderCollectionDetails } from "../services/orderService.js";

// Note: mobile is fetched internally ONLY so Order.toSafeJSON() can include it
// exclusively when that user has granted contactConsent on this specific order.
const ORDER_POPULATE = [
  { path: "buyerId", select: "name location buyerType mobile" },
  { path: "farmerId", select: "name location mobile" },
  { path: "productId", select: "productName images location" },
];

async function findParticipantOrder(id, user, res) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(404).json({ error: "Order not found." });
    return null;
  }

  const order = await Order.findById(id).populate(ORDER_POPULATE);
  if (!order) {
    res.status(404).json({ error: "Order not found." });
    return null;
  }

  const uid = user._id.toString();
  const buyerId = order.buyerId?._id?.toString?.() || order.buyerId?.toString?.();
  const farmerId = order.farmerId?._id?.toString?.() || order.farmerId?.toString?.();

  if (uid !== buyerId && uid !== farmerId) {
    res.status(403).json({
      error: "You do not have permission to access this order.",
    });
    return null;
  }

  return order;
}

export async function listMyOrders(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const filter =
      req.user.role === "farmer"
        ? { farmerId: req.user._id }
        : { buyerId: req.user._id };

    if (typeof req.query.status === "string" && req.query.status.trim() !== "") {
      const status = req.query.status.trim();
      if (!ALLOWED_ORDER_STATUSES.includes(status)) {
        return res.status(400).json({ error: "Invalid order status filter." });
      }
      filter.status = status;
    }

    const orders = await Order.find(filter)
      .populate(ORDER_POPULATE)
      .sort({ createdAt: -1 });

    const safeOrders = orders.map((o) => o.toSafeJSON());
    return res.status(200).json({
      orders: safeOrders,
      summary: {
        totalCount: safeOrders.length,
        activeCount: safeOrders.filter(
          (o) => o.status !== "completed" && o.status !== "cancelled"
        ).length,
      },
    });
  } catch {
    return res.status(500).json({ error: "Could not load orders." });
  }
}

export async function getOrderById(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const order = await findParticipantOrder(req.params.id, req.user, res);
    if (!order) return;

    return res.status(200).json({ order: order.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not load order details." });
  }
}

export async function updateOrderStatus(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const order = await findParticipantOrder(req.params.id, req.user, res);
    if (!order) return;

    const farmerId = order.farmerId?._id?.toString?.() || order.farmerId?.toString?.();
    if (req.user.role !== "farmer" || farmerId !== req.user._id.toString()) {
      return res.status(403).json({
        error: "Only the farmer can update order progress.",
      });
    }

    if (order.status === "cancelled" || order.status === "completed") {
      return res.status(409).json({
        error: `Cannot update an order that is already ${order.status}.`,
      });
    }

    const nextStatus =
      typeof req.body?.status === "string" ? req.body.status.trim() : "";
    const currentIdx = FORWARD_ORDER_PROGRESSION.indexOf(order.status);
    const nextIdx = FORWARD_ORDER_PROGRESSION.indexOf(nextStatus);

    if (nextIdx === -1 || nextIdx <= currentIdx) {
      return res.status(400).json({
        error: "Order status can only move forward.",
      });
    }

    const updated = await Order.findOneAndUpdate(
      { _id: order._id, status: order.status },
      { $set: { status: nextStatus } },
      { new: true }
    ).populate(ORDER_POPULATE);

    if (!updated) {
      return res.status(409).json({
        error: "Order status changed concurrently. Please refresh.",
      });
    }

    await notify(
      updated.buyerId?._id || updated.buyerId,
      "order_status_changed",
      {
        orderId: updated._id.toString(),
        productName: updated.productName,
        status: nextStatus,
      },
      {
        actorUserId: req.user._id,
        link: `/buyer/orders/${updated._id}`,
      }
    );

    return res.status(200).json({ order: updated.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not update order status." });
  }
}

export async function cancelOrder(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const order = await findParticipantOrder(req.params.id, req.user, res);
    if (!order) return;

    if (order.status === "completed") {
      return res.status(409).json({
        error: "Completed orders cannot be cancelled.",
      });
    }

    if (order.status === "cancelled") {
      return res.status(409).json({
        error: "This order is already cancelled.",
      });
    }

    const cancelledOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        status: { $nin: ["completed", "cancelled"] },
      },
      {
        $set: {
          status: "cancelled",
          cancelledBy: req.user.role,
        },
      },
      { new: true }
    ).populate(ORDER_POPULATE);

    if (!cancelledOrder) {
      return res.status(409).json({
        error: "Order is already completed or cancelled.",
      });
    }

    // Restore stock at most once using conditional stockRestored flag.
    const claimedRestore = await Order.findOneAndUpdate(
      { _id: cancelledOrder._id, stockRestored: false },
      { $set: { stockRestored: true } },
      { new: true }
    );

    if (claimedRestore) {
      const productId =
        cancelledOrder.productId?._id || cancelledOrder.productId;
      await Product.updateOne(
        { _id: productId },
        { $inc: { quantity: cancelledOrder.quantity, version: 1 } }
      );
      await Product.updateOne(
        { _id: productId, availability: "sold_out", quantity: { $gt: 0 } },
        { $set: { availability: "available" } }
      );
    }

    const otherUserId =
      req.user.role === "buyer"
        ? cancelledOrder.farmerId?._id || cancelledOrder.farmerId
        : cancelledOrder.buyerId?._id || cancelledOrder.buyerId;
    const otherRole = req.user.role === "buyer" ? "farmer" : "buyer";

    await notify(
      otherUserId,
      "order_cancelled",
      {
        orderId: cancelledOrder._id.toString(),
        productName: cancelledOrder.productName,
      },
      {
        actorUserId: req.user._id,
        link: `/${otherRole}/orders/${cancelledOrder._id}`,
      }
    );

    return res.status(200).json({ order: cancelledOrder.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not cancel order." });
  }
}

export async function markOrderPaymentByFarmer(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const order = await findParticipantOrder(req.params.id, req.user, res);
    if (!order) return;

    const farmerId = order.farmerId?._id?.toString?.() || order.farmerId?.toString?.();
    if (req.user.role !== "farmer" || farmerId !== req.user._id.toString()) {
      return res.status(403).json({
        error: "Only the farmer can mark direct payment as received.",
      });
    }

    if (order.status === "cancelled") {
      return res.status(409).json({
        error: "Cannot mark payment on a cancelled order.",
      });
    }

    order.paymentStatus = "marked_paid_by_farmer";
    await order.save();

    await notify(
      order.buyerId?._id || order.buyerId,
      "payment_marked_by_farmer",
      {
        orderId: order._id.toString(),
        productName: order.productName,
      },
      {
        actorUserId: req.user._id,
        link: `/buyer/orders/${order._id}`,
      }
    );

    return res.status(200).json({ order: order.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not update payment status." });
  }
}

export async function updateOrderContactConsent(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const order = await findParticipantOrder(req.params.id, req.user, res);
    if (!order) return;

    if (typeof req.body?.sharePhone !== "boolean") {
      return res.status(400).json({
        error: "sharePhone must be true or false.",
      });
    }

    if (!order.contactConsent) {
      order.contactConsent = { farmerShared: false, buyerShared: false };
    }

    if (req.user.role === "farmer") {
      order.contactConsent.farmerShared = req.body.sharePhone;
    } else {
      order.contactConsent.buyerShared = req.body.sharePhone;
    }

    await order.save();
    return res.status(200).json({ order: order.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not update contact sharing setting." });
  }
}

export async function proposeCollectionDetails(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const order = await findParticipantOrder(req.params.id, req.user, res);
    if (!order) return;

    if (order.status === "completed" || order.status === "cancelled") {
      return res.status(409).json({
        error: `Cannot update collection details on a ${order.status} order.`,
      });
    }

    const method =
      typeof req.body?.method === "string" ? req.body.method.trim() : "";
    if (!ALLOWED_COLLECTION_METHODS.includes(method)) {
      return res.status(400).json({
        error: "Method must be 'buyer_pickup', 'farmer_delivery', or 'other'.",
      });
    }

    const scheduledDate = new Date(req.body?.scheduledAt);
    if (!req.body?.scheduledAt || Number.isNaN(scheduledDate.getTime())) {
      return res.status(400).json({
        error: "Please enter a valid collection date and time.",
      });
    }

    const place =
      typeof req.body?.place === "string" ? req.body.place.trim() : "";
    if (place.length < 2 || place.length > 200) {
      return res.status(400).json({
        error: "Place or address must be between 2 and 200 characters.",
      });
    }

    const notes =
      typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
    if (notes.length > 400) {
      return res.status(400).json({
        error: "Collection notes cannot exceed 400 characters.",
      });
    }

    await proposeOrderCollectionDetails({
      order,
      actorRole: req.user.role,
      actorUserId: req.user._id,
      method,
      scheduledAt: scheduledDate,
      place,
      notes,
    });

    return res.status(200).json({ order: order.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not save collection details." });
  }
}

export async function confirmCollectionDetails(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const order = await findParticipantOrder(req.params.id, req.user, res);
    if (!order) return;

    if (order.status === "completed" || order.status === "cancelled") {
      return res.status(409).json({
        error: `Cannot confirm collection on a ${order.status} order.`,
      });
    }

    if (!order.collectionDetails?.proposedBy) {
      return res.status(400).json({
        error: "No collection details have been proposed yet.",
      });
    }

    if (order.collectionDetails.proposedBy === req.user.role) {
      return res.status(400).json({
        error: "The other party must confirm the collection details you proposed.",
      });
    }

    order.collectionDetails.confirmedBy = req.user.role;
    order.collectionDetails.confirmedAt = new Date();

    if (order.status === "accepted") {
      order.status = "collection_scheduled";
    }

    await order.save();

    const otherUserId =
      req.user.role === "buyer"
        ? order.farmerId?._id || order.farmerId
        : order.buyerId?._id || order.buyerId;
    const otherRole = req.user.role === "buyer" ? "farmer" : "buyer";

    await notify(
      otherUserId,
      "collection_confirmed",
      {
        orderId: order._id.toString(),
        productName: order.productName,
      },
      {
        actorUserId: req.user._id,
        link: `/${otherRole}/orders/${order._id}`,
      }
    );

    return res.status(200).json({ order: order.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not confirm collection details." });
  }
}
