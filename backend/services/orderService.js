import Order from "../models/Order.js";
import Product from "../models/Product.js";
import { notify } from "./notificationService.js";

/**
 * Shared atomic stock reservation and Order creation helper.
 * Used by both direct PurchaseRequest acceptance and BuyerRequirement response approval.
 * Does not require MongoDB replica-set transactions.
 */
export async function reserveStockAndCreateOrder({
  productId,
  buyerId,
  farmerId,
  quantity,
  agreedPricePerUnit,
  purchaseRequestId = null,
  requirementId = null,
  requirementResponseId = null,
  onRollbackLock = null,
}) {
  // 1. Atomically reserve stock only if product is available and has enough quantity.
  const updatedProduct = await Product.findOneAndUpdate(
    {
      _id: productId,
      availability: "available",
      quantity: { $gte: quantity },
    },
    {
      $inc: { quantity: -quantity, version: 1 },
    },
    { new: true }
  );

  if (!updatedProduct) {
    if (typeof onRollbackLock === "function") {
      await onRollbackLock();
    }
    return {
      ok: false,
      status: 409,
      error: "Not enough stock available to complete this order.",
    };
  }

  if (updatedProduct.quantity <= 0) {
    await Product.updateOne(
      { _id: updatedProduct._id, quantity: { $lte: 0 } },
      { $set: { availability: "sold_out" } }
    );
  }

  // 2. Create the Order (server always calculates totalAmount; unique indexes guard duplicates).
  const totalAmount = Math.round(quantity * agreedPricePerUnit * 100) / 100;
  try {
    const order = await Order.create({
      purchaseRequestId: purchaseRequestId || null,
      requirementId: requirementId || null,
      requirementResponseId: requirementResponseId || null,
      buyerId,
      farmerId,
      productId: updatedProduct._id,
      productName: updatedProduct.productName,
      quantity,
      unit: updatedProduct.unit,
      agreedPricePerUnit,
      totalAmount,
      paymentMethod: "offline",
      paymentStatus: "pending",
      status: "accepted",
    });
    return { ok: true, order, product: updatedProduct };
  } catch (orderErr) {
    // Restore reserved stock and rollback caller lock on failure
    await Product.updateOne(
      { _id: updatedProduct._id },
      { $inc: { quantity, version: 1 } }
    );
    await Product.updateOne(
      { _id: updatedProduct._id, availability: "sold_out", quantity: { $gt: 0 } },
      { $set: { availability: "available" } }
    );
    if (typeof onRollbackLock === "function") {
      await onRollbackLock();
    }

    if (orderErr?.code === 11000) {
      return {
        ok: false,
        status: 409,
        error: "An order already exists for this offer.",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Could not create order.",
    };
  }
}

/**
 * Shared Step 7B collection/delivery detail proposer reused by REST API and Telephone Assistant.
 */
export async function proposeOrderCollectionDetails({
  order,
  actorRole,
  actorUserId,
  method,
  scheduledAt,
  place,
  notes = "",
}) {
  order.collectionDetails = {
    method,
    scheduledAt,
    place,
    notes,
    proposedBy: actorRole,
    confirmedBy: null,
    confirmedAt: null,
  };

  await order.save();

  const otherUserId =
    actorRole === "buyer"
      ? order.farmerId?._id || order.farmerId
      : order.buyerId?._id || order.buyerId;
  const otherRole = actorRole === "buyer" ? "farmer" : "buyer";

  await notify(
    otherUserId,
    "collection_proposed",
    {
      orderId: order._id.toString(),
      productName: order.productName,
    },
    {
      actorUserId,
      link: `/${otherRole}/orders/${order._id}`,
    }
  );

  return order;
}
