import mongoose from "mongoose";
import Product from "../models/Product.js";
import PurchaseRequest, {
  ALLOWED_REQUEST_STATUSES,
  OPEN_REQUEST_STATUSES,
} from "../models/PurchaseRequest.js";
import Order from "../models/Order.js";
import { ensureDatabaseReady } from "../utils/ownership.js";
import { notify } from "../services/notificationService.js";
import { reserveStockAndCreateOrder } from "../services/orderService.js";
import {
  validateCounterOfferInput,
  validateCreateRequestInput,
} from "../utils/transactionValidation.js";

const REQUEST_POPULATE = [
  { path: "buyerId", select: "name location buyerType" },
  { path: "farmerId", select: "name location" },
  {
    path: "productId",
    select: "productName images category unit pricePerUnit quantity availability",
  },
];

async function findParticipantRequest(id, user, res) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(404).json({ error: "Purchase request not found." });
    return null;
  }

  const doc = await PurchaseRequest.findById(id).populate(REQUEST_POPULATE);
  if (!doc) {
    res.status(404).json({ error: "Purchase request not found." });
    return null;
  }

  const uid = user._id.toString();
  const buyerId = doc.buyerId?._id?.toString?.() || doc.buyerId?.toString?.();
  const farmerId = doc.farmerId?._id?.toString?.() || doc.farmerId?.toString?.();

  if (uid !== buyerId && uid !== farmerId) {
    res.status(403).json({
      error: "You do not have permission to access this purchase request.",
    });
    return null;
  }

  return doc;
}

export async function createPurchaseRequest(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const validation = validateCreateRequestInput(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  const { productId, quantity, proposedPrice, message } = validation.data;

  try {
    const product = await Product.findById(productId);
    if (!product || product.availability !== "available" || product.quantity <= 0) {
      return res.status(404).json({
        error: "This product is not currently available.",
      });
    }

    if (product.farmerId.toString() === req.user._id.toString()) {
      return res.status(400).json({
        error: "You cannot send a purchase request for your own product.",
      });
    }

    if (quantity > product.quantity) {
      return res.status(400).json({
        error: `Not enough stock available. Maximum available is ${product.quantity} ${product.unit}.`,
      });
    }

    const existingOpen = await PurchaseRequest.findOne({
      buyerId: req.user._id,
      productId: product._id,
      status: { $in: OPEN_REQUEST_STATUSES },
    });
    if (existingOpen) {
      return res.status(409).json({
        error: "You already have an open purchase request for this product.",
      });
    }

    const created = await PurchaseRequest.create({
      buyerId: req.user._id,
      farmerId: product.farmerId,
      productId: product._id,
      requestedQuantity: quantity,
      unit: product.unit,
      listedPrice: product.pricePerUnit,
      offers: [
        {
          by: "buyer",
          pricePerUnit: proposedPrice,
          quantity,
          message,
          createdAt: new Date(),
        },
      ],
      status: "pending",
    });

    await created.populate(REQUEST_POPULATE);

    await notify(
      product.farmerId,
      "new_purchase_request",
      {
        requestId: created._id.toString(),
        productName: product.productName,
        quantity,
        unit: product.unit,
        price: proposedPrice,
      },
      {
        actorUserId: req.user._id,
        link: `/farmer/requests/${created._id}`,
      }
    );

    return res.status(201).json({ request: created.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not send purchase request." });
  }
}

export async function listMyPurchaseRequests(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const filter =
      req.user.role === "farmer"
        ? { farmerId: req.user._id }
        : { buyerId: req.user._id };

    if (typeof req.query.status === "string" && req.query.status.trim() !== "") {
      const status = req.query.status.trim();
      if (!ALLOWED_REQUEST_STATUSES.includes(status)) {
        return res.status(400).json({ error: "Invalid request status filter." });
      }
      filter.status = status;
    } else if (req.query.negotiating === "true") {
      filter.status = { $in: ["offer_received", "negotiation"] };
    }

    const requests = await PurchaseRequest.find(filter)
      .populate(REQUEST_POPULATE)
      .sort({ updatedAt: -1 });

    const safeRequests = requests.map((item) => item.toSafeJSON());
    return res.status(200).json({
      requests: safeRequests,
      summary: {
        totalCount: safeRequests.length,
        openCount: safeRequests.filter((r) =>
          OPEN_REQUEST_STATUSES.includes(r.status)
        ).length,
        negotiationCount: safeRequests.filter(
          (r) => r.status === "offer_received" || r.status === "negotiation"
        ).length,
      },
    });
  } catch {
    return res.status(500).json({ error: "Could not load purchase requests." });
  }
}

export async function getPurchaseRequestById(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findParticipantRequest(req.params.id, req.user, res);
    if (!doc) return;

    return res.status(200).json({ request: doc.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not load purchase request." });
  }
}

export async function counterOfferPurchaseRequest(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findParticipantRequest(req.params.id, req.user, res);
    if (!doc) return;

    if (!OPEN_REQUEST_STATUSES.includes(doc.status)) {
      return res.status(409).json({
        error: "This purchase request is already closed and cannot be negotiated.",
      });
    }

    const latestOffer = doc.offers[doc.offers.length - 1] || {
      pricePerUnit: doc.listedPrice,
      quantity: doc.requestedQuantity,
    };

    const validation = validateCounterOfferInput(req.body, latestOffer);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.errors[0],
        errors: validation.errors,
      });
    }

    const { pricePerUnit, quantity, message } = validation.data;

    const product = await Product.findById(doc.productId._id || doc.productId);
    if (!product || product.availability !== "available" || product.quantity <= 0) {
      return res.status(404).json({ error: "This product is no longer available." });
    }

    if (quantity > product.quantity) {
      return res.status(400).json({
        error: `Not enough stock available. Maximum available is ${product.quantity} ${product.unit}.`,
      });
    }

    const nextOffer = {
      by: req.user.role,
      pricePerUnit,
      quantity,
      message,
      createdAt: new Date(),
    };

    // First counter-offer moves status to "offer_received"; ongoing turns become "negotiation".
    const nextStatus = doc.offers.length <= 1 ? "offer_received" : "negotiation";

    const updated = await PurchaseRequest.findOneAndUpdate(
      {
        _id: doc._id,
        status: { $in: OPEN_REQUEST_STATUSES },
      },
      {
        $push: { offers: nextOffer },
        $set: { status: nextStatus },
      },
      { new: true }
    ).populate(REQUEST_POPULATE);

    if (!updated) {
      return res.status(409).json({
        error: "This purchase request is no longer open for negotiation.",
      });
    }

    const otherUserId =
      req.user.role === "buyer"
        ? updated.farmerId?._id || updated.farmerId
        : updated.buyerId?._id || updated.buyerId;
    const otherRole = req.user.role === "buyer" ? "farmer" : "buyer";
    const notifType =
      req.user.role === "buyer" ? "buyer_counter_offer" : "farmer_counter_offer";

    await notify(
      otherUserId,
      notifType,
      {
        requestId: updated._id.toString(),
        productName: product.productName,
        quantity,
        unit: product.unit,
        price: pricePerUnit,
      },
      {
        actorUserId: req.user._id,
        link: `/${otherRole}/requests/${updated._id}`,
      }
    );

    return res.status(200).json({ request: updated.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not send counter-offer." });
  }
}

export async function acceptPurchaseRequest(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findParticipantRequest(req.params.id, req.user, res);
    if (!doc) return;

    if (!OPEN_REQUEST_STATUSES.includes(doc.status)) {
      return res.status(409).json({
        error: "This purchase request has already been processed.",
      });
    }

    const offersCount = doc.offers.length;
    const latestOffer = offersCount > 0 ? doc.offers[offersCount - 1] : null;
    if (!latestOffer) {
      return res.status(400).json({ error: "No offer found to accept." });
    }

    if (latestOffer.by === req.user.role) {
      return res.status(400).json({
        error: "You cannot accept your own offer. Wait for the other party to respond.",
      });
    }

    const previousStatus = doc.status;
    const agreedQty = latestOffer.quantity;
    const agreedPrice = latestOffer.pricePerUnit;
    const productId = doc.productId?._id || doc.productId;
    const buyerId = doc.buyerId?._id || doc.buyerId;
    const farmerId = doc.farmerId?._id || doc.farmerId;

    // 1. Atomically lock the PurchaseRequest from an open status to "accepted".
    // Prevents double-clicks or concurrent accept calls from proceeding.
    const lockedRequest = await PurchaseRequest.findOneAndUpdate(
      {
        _id: doc._id,
        status: { $in: OPEN_REQUEST_STATUSES },
        offers: { $size: offersCount },
      },
      {
        $set: { status: "accepted" },
      },
      { new: true }
    );

    if (!lockedRequest) {
      return res.status(409).json({
        error: "This purchase request was updated or already accepted. Please refresh.",
      });
    }

    // 2 & 3. Atomically reserve stock and create Order via shared orderService.
    const reservation = await reserveStockAndCreateOrder({
      productId,
      buyerId,
      farmerId,
      quantity: agreedQty,
      agreedPricePerUnit: agreedPrice,
      purchaseRequestId: lockedRequest._id,
      onRollbackLock: async () => {
        await PurchaseRequest.updateOne(
          { _id: lockedRequest._id, status: "accepted", orderId: null },
          { $set: { status: previousStatus } }
        );
      },
    });

    if (!reservation.ok) {
      return res.status(reservation.status).json({
        error:
          reservation.status === 409 &&
          reservation.error.includes("Not enough stock")
            ? "Not enough stock available to accept this request."
            : reservation.error,
      });
    }

    const { order, product: updatedProduct } = reservation;

    await PurchaseRequest.updateOne(
      { _id: lockedRequest._id },
      { $set: { orderId: order._id } }
    );

    const populatedRequest = await PurchaseRequest.findById(lockedRequest._id).populate(
      REQUEST_POPULATE
    );
    const populatedOrder = await Order.findById(order._id).populate([
      { path: "buyerId", select: "name location buyerType" },
      { path: "farmerId", select: "name location" },
      { path: "productId", select: "productName images location" },
    ]);

    if (req.user.role === "farmer") {
      await notify(
        buyerId,
        "farmer_accepted_request",
        {
          orderId: order._id.toString(),
          requestId: lockedRequest._id.toString(),
          productName: updatedProduct.productName,
        },
        {
          actorUserId: req.user._id,
          link: `/buyer/orders/${order._id}`,
        }
      );
    } else {
      await notify(
        farmerId,
        "order_status_changed",
        {
          orderId: order._id.toString(),
          requestId: lockedRequest._id.toString(),
          productName: updatedProduct.productName,
          status: "accepted",
        },
        {
          actorUserId: req.user._id,
          link: `/farmer/orders/${order._id}`,
        }
      );
    }

    return res.status(200).json({
      request: populatedRequest.toSafeJSON(),
      order: populatedOrder.toSafeJSON(),
    });
  } catch {
    return res.status(500).json({ error: "Could not accept purchase request." });
  }
}

export async function rejectPurchaseRequest(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findParticipantRequest(req.params.id, req.user, res);
    if (!doc) return;

    const farmerId = doc.farmerId?._id?.toString?.() || doc.farmerId?.toString?.();
    if (req.user.role !== "farmer" || farmerId !== req.user._id.toString()) {
      return res.status(403).json({ error: "Only the farmer can reject this request." });
    }

    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";

    const updated = await PurchaseRequest.findOneAndUpdate(
      {
        _id: doc._id,
        status: { $in: OPEN_REQUEST_STATUSES },
      },
      {
        $set: { status: "rejected", rejectionReason: reason },
      },
      { new: true }
    ).populate(REQUEST_POPULATE);

    if (!updated) {
      return res.status(409).json({
        error: "This purchase request is already closed.",
      });
    }

    await notify(
      updated.buyerId?._id || updated.buyerId,
      "farmer_rejected_request",
      {
        requestId: updated._id.toString(),
        productName: updated.productId?.productName || "",
      },
      {
        actorUserId: req.user._id,
        link: `/buyer/requests/${updated._id}`,
      }
    );

    return res.status(200).json({ request: updated.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not reject purchase request." });
  }
}

export async function cancelPurchaseRequest(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findParticipantRequest(req.params.id, req.user, res);
    if (!doc) return;

    const buyerId = doc.buyerId?._id?.toString?.() || doc.buyerId?.toString?.();
    if (req.user.role !== "buyer" || buyerId !== req.user._id.toString()) {
      return res.status(403).json({ error: "Only the buyer can cancel this request." });
    }

    const updated = await PurchaseRequest.findOneAndUpdate(
      {
        _id: doc._id,
        status: { $in: OPEN_REQUEST_STATUSES },
      },
      {
        $set: { status: "cancelled" },
      },
      { new: true }
    ).populate(REQUEST_POPULATE);

    if (!updated) {
      return res.status(409).json({
        error: "Only open purchase requests can be cancelled.",
      });
    }

    await notify(
      updated.farmerId?._id || updated.farmerId,
      "buyer_cancelled_request",
      {
        requestId: updated._id.toString(),
        productName: updated.productId?.productName || "",
      },
      {
        actorUserId: req.user._id,
        link: `/farmer/requests/${updated._id}`,
      }
    );

    return res.status(200).json({ request: updated.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not cancel purchase request." });
  }
}
