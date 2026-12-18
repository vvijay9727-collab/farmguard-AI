import mongoose from "mongoose";
import BuyerRequirement, {
  ALLOWED_REQUIREMENT_STATUSES,
} from "../models/BuyerRequirement.js";
import RequirementResponse, {
  ACTIVE_RESPONSE_STATUSES,
  ALLOWED_RESPONSE_STATUSES,
} from "../models/RequirementResponse.js";
import Product, { ALLOWED_CATEGORIES } from "../models/Product.js";
import Order from "../models/Order.js";
import { ensureDatabaseReady } from "../utils/ownership.js";
import { notify } from "../services/notificationService.js";
import { reserveStockAndCreateOrder } from "../services/orderService.js";
import {
  expireStaleRequirementsBeforeQuery,
  getRemainingQuantity,
  productMatchesRequirement,
  submitFarmerRequirementResponse,
} from "../services/requirementDomainService.js";
import {
  validateBuyerRequirementInput,
  validateRequirementResponseInput,
} from "../utils/requirementValidation.js";

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function findOwnedRequirement(id, buyerId, res) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(404).json({ error: "Requirement not found." });
    return null;
  }
  const doc = await BuyerRequirement.findById(id).populate({
    path: "buyerId",
    select: "name location buyerType",
  });
  if (!doc) {
    res.status(404).json({ error: "Requirement not found." });
    return null;
  }
  const ownerId = doc.buyerId?._id?.toString?.() || doc.buyerId?.toString?.();
  if (ownerId !== buyerId.toString()) {
    res
      .status(403)
      .json({ error: "You do not have permission to access this requirement." });
    return null;
  }
  return doc;
}

// ---------------------------------------------------------------------------
// BUYER ENDPOINTS
// ---------------------------------------------------------------------------

export async function createBuyerRequirement(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const validation = validateBuyerRequirementInput(req.body, { partial: false });
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  try {
    const created = await BuyerRequirement.create({
      buyerId: req.user._id,
      ...validation.data,
      status: "open",
    });
    await created.populate({
      path: "buyerId",
      select: "name location buyerType",
    });

    return res.status(201).json({
      requirement: created.toSafeJSON(),
    });
  } catch {
    return res.status(500).json({ error: "Could not create buyer requirement." });
  }
}

export async function listMyBuyerRequirements(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    await expireStaleRequirementsBeforeQuery();

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(30, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const lite = req.query.lite === "true" || req.query.lite === "1";

    const filter = { buyerId: req.user._id };
    if (typeof req.query.status === "string" && req.query.status.trim() !== "") {
      const status = req.query.status.trim();
      if (!ALLOWED_REQUIREMENT_STATUSES.includes(status)) {
        return res.status(400).json({ error: "Invalid requirement status filter." });
      }
      filter.status = status;
    }

    const totalItems = await BuyerRequirement.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    const docs = await BuyerRequirement.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const reqIds = docs.map((d) => d._id);
    const responseCounts =
      reqIds.length > 0
        ? await RequirementResponse.aggregate([
            {
              $match: {
                requirementId: { $in: reqIds },
                status: { $in: ["farmer_responded", "buyer_approved"] },
              },
            },
            {
              $group: {
                _id: "$requirementId",
                total: { $sum: 1 },
                pending: {
                  $sum: {
                    $cond: [{ $eq: ["$status", "farmer_responded"] }, 1, 0],
                  },
                },
              },
            },
          ])
        : [];

    const countMap = new Map(
      responseCounts.map((r) => [r._id.toString(), { total: r.total, pending: r.pending }])
    );

    const openCount = await BuyerRequirement.countDocuments({
      buyerId: req.user._id,
      status: "open",
    });

    const requirements = docs.map((d) => {
      const json = d.toSafeJSON();
      const counts = countMap.get(json.id) || { total: 0, pending: 0 };
      if (lite) {
        return {
          id: json.id,
          productName: json.productName,
          category: json.category,
          quantity: json.quantity,
          remainingQuantity: json.remainingQuantity,
          unit: json.unit,
          maxPricePerUnit: json.maxPricePerUnit,
          location: json.location,
          status: json.status,
          expiresAt: json.expiresAt,
          responseCount: counts.total,
          pendingResponseCount: counts.pending,
        };
      }
      return {
        ...json,
        responseCount: counts.total,
        pendingResponseCount: counts.pending,
      };
    });

    return res.status(200).json({
      requirements,
      pagination: { page, limit, totalItems, totalPages },
      summary: { openCount, totalCount: totalItems },
    });
  } catch {
    return res.status(500).json({ error: "Could not load your requirements." });
  }
}

export async function updateMyBuyerRequirement(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const validation = validateBuyerRequirementInput(req.body, { partial: true });
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  try {
    await expireStaleRequirementsBeforeQuery();
    const doc = await findOwnedRequirement(req.params.id, req.user._id, res);
    if (!doc) return;

    if (doc.status !== "open") {
      return res.status(409).json({
        error: "Only open requirements can be edited.",
      });
    }

    if (
      validation.data.quantity !== undefined &&
      validation.data.quantity < (doc.approvedQuantity || 0)
    ) {
      return res.status(400).json({
        error: `Quantity cannot be less than already approved quantity (${doc.approvedQuantity} ${doc.unit}).`,
      });
    }

    Object.assign(doc, validation.data);
    await doc.save();

    return res.status(200).json({ requirement: doc.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not update requirement." });
  }
}

export async function closeMyBuyerRequirement(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const doc = await findOwnedRequirement(req.params.id, req.user._id, res);
    if (!doc) return;

    if (doc.status !== "open") {
      return res.status(409).json({
        error: `Requirement is already ${doc.status}.`,
      });
    }

    doc.status = "closed";
    await doc.save();

    return res.status(200).json({ requirement: doc.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not close requirement." });
  }
}

export async function getBuyerRequirementResponses(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    await expireStaleRequirementsBeforeQuery();
    const doc = await findOwnedRequirement(req.params.id, req.user._id, res);
    if (!doc) return;

    const responses = await RequirementResponse.find({ requirementId: doc._id })
      .populate([
        { path: "farmerId", select: "name location" },
        {
          path: "productId",
          select: "productName category unit pricePerUnit quantity availability images location",
        },
      ])
      .sort({ createdAt: -1 });

    return res.status(200).json({
      requirement: doc.toSafeJSON(),
      responses: responses.map((r) => r.toSafeJSON()),
    });
  } catch {
    return res.status(500).json({ error: "Could not load requirement responses." });
  }
}

export async function approveRequirementResponse(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const { responseId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(responseId)) {
    return res.status(404).json({ error: "Farmer response not found." });
  }

  try {
    await expireStaleRequirementsBeforeQuery();

    const response = await RequirementResponse.findById(responseId).populate("productId");
    if (!response) {
      return res.status(404).json({ error: "Farmer response not found." });
    }

    const requirement = await BuyerRequirement.findById(response.requirementId);
    if (!requirement) {
      return res.status(404).json({ error: "Requirement not found." });
    }

    if (requirement.buyerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: "You do not have permission to approve this response.",
      });
    }

    if (requirement.status !== "open") {
      return res.status(409).json({
        error: `Cannot approve responses because this requirement is ${requirement.status}.`,
      });
    }

    const remaining = getRemainingQuantity(requirement);
    if (remaining <= 0) {
      return res.status(409).json({
        error: "This requirement is already fulfilled.",
      });
    }

    const agreedQty = Math.min(Number(response.quantityOffered), remaining);
    if (agreedQty <= 0) {
      return res.status(400).json({ error: "Invalid offered quantity." });
    }

    // 1. Atomically lock response from "farmer_responded" -> "buyer_approved"
    // Prevents double-click or concurrent approve requests from creating duplicate orders.
    const lockedResponse = await RequirementResponse.findOneAndUpdate(
      {
        _id: response._id,
        status: "farmer_responded",
        orderId: null,
      },
      {
        $set: { status: "buyer_approved" },
      },
      { new: true }
    );

    if (!lockedResponse) {
      return res.status(409).json({
        error: "This response was already approved or updated. Please refresh.",
      });
    }

    // 2. Atomically reserve stock and create Order via shared orderService.
    const reservation = await reserveStockAndCreateOrder({
      productId: response.productId?._id || response.productId,
      buyerId: requirement.buyerId,
      farmerId: response.farmerId,
      quantity: agreedQty,
      agreedPricePerUnit: response.pricePerUnit,
      requirementId: requirement._id,
      requirementResponseId: lockedResponse._id,
      onRollbackLock: async () => {
        await RequirementResponse.updateOne(
          { _id: lockedResponse._id, status: "buyer_approved", orderId: null },
          { $set: { status: "farmer_responded" } }
        );
      },
    });

    if (!reservation.ok) {
      return res.status(reservation.status).json({
        error:
          reservation.status === 409 &&
          reservation.error.includes("Not enough stock")
            ? "Farmer does not have enough stock left to approve this response."
            : reservation.error,
      });
    }

    const { order, product: updatedProduct } = reservation;

    // 3. Link orderId to response and update approved quantity on requirement
    // Close requirement (status -> "fulfilled") when cumulative approved quantity covers the requirement.
    await RequirementResponse.updateOne(
      { _id: lockedResponse._id },
      { $set: { orderId: order._id } }
    );

    const updatedReq = await BuyerRequirement.findByIdAndUpdate(
      requirement._id,
      { $inc: { approvedQuantity: agreedQty } },
      { new: true }
    );

    if (updatedReq && updatedReq.approvedQuantity >= updatedReq.quantity) {
      await BuyerRequirement.updateOne(
        { _id: updatedReq._id, status: "open" },
        { $set: { status: "fulfilled" } }
      );
      updatedReq.status = "fulfilled";
    }

    const populatedResponse = await RequirementResponse.findById(
      lockedResponse._id
    ).populate([
      { path: "farmerId", select: "name location" },
      {
        path: "productId",
        select: "productName category unit pricePerUnit quantity availability images location",
      },
    ]);

    const populatedOrder = await Order.findById(order._id).populate([
      { path: "buyerId", select: "name location buyerType" },
      { path: "farmerId", select: "name location" },
      { path: "productId", select: "productName images location" },
    ]);

    await notify(
      response.farmerId,
      "requirement_approved",
      {
        requirementId: requirement._id.toString(),
        responseId: lockedResponse._id.toString(),
        orderId: order._id.toString(),
        productName: updatedProduct.productName,
        quantity: agreedQty,
        unit: updatedProduct.unit,
        price: response.pricePerUnit,
      },
      {
        actorUserId: req.user._id,
        link: `/farmer/orders/${order._id}`,
      }
    );

    return res.status(200).json({
      requirement: updatedReq ? updatedReq.toSafeJSON() : requirement.toSafeJSON(),
      response: populatedResponse.toSafeJSON(),
      order: populatedOrder.toSafeJSON(),
    });
  } catch {
    return res.status(500).json({ error: "Could not approve response." });
  }
}

export async function rejectRequirementResponse(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const { responseId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(responseId)) {
    return res.status(404).json({ error: "Farmer response not found." });
  }

  try {
    const response = await RequirementResponse.findById(responseId).populate({
      path: "productId",
      select: "productName",
    });
    if (!response) {
      return res.status(404).json({ error: "Farmer response not found." });
    }

    const requirement = await BuyerRequirement.findById(response.requirementId);
    if (!requirement) {
      return res.status(404).json({ error: "Requirement not found." });
    }

    if (requirement.buyerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: "You do not have permission to reject this response.",
      });
    }

    const rejected = await RequirementResponse.findOneAndUpdate(
      { _id: response._id, status: "farmer_responded" },
      { $set: { status: "buyer_rejected" } },
      { new: true }
    ).populate([
      { path: "farmerId", select: "name location" },
      {
        path: "productId",
        select: "productName category unit pricePerUnit quantity availability images location",
      },
    ]);

    if (!rejected) {
      return res.status(409).json({
        error: "This response can no longer be rejected.",
      });
    }

    await notify(
      response.farmerId,
      "requirement_rejected",
      {
        requirementId: requirement._id.toString(),
        responseId: rejected._id.toString(),
        productName: requirement.productName,
      },
      {
        actorUserId: req.user._id,
        link: "/farmer/wanted",
      }
    );

    return res.status(200).json({ response: rejected.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not reject response." });
  }
}

// ---------------------------------------------------------------------------
// FARMER ENDPOINTS
// ---------------------------------------------------------------------------

export async function listOpenBuyerRequirements(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const now = new Date();
    await expireStaleRequirementsBeforeQuery();

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(30, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const lite = req.query.lite === "true" || req.query.lite === "1";

    const filter = {
      status: "open",
      expiresAt: { $gt: now },
      buyerId: { $ne: req.user._id },
    };

    if (typeof req.query.search === "string" && req.query.search.trim() !== "") {
      filter.productName = {
        $regex: escapeRegex(req.query.search.trim()),
        $options: "i",
      };
    }
    if (typeof req.query.category === "string" && req.query.category.trim() !== "") {
      const category = req.query.category.trim();
      if (!ALLOWED_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: "Invalid category filter." });
      }
      filter.category = category;
    }
    if (typeof req.query.location === "string" && req.query.location.trim() !== "") {
      filter.location = {
        $regex: escapeRegex(req.query.location.trim()),
        $options: "i",
      };
    }
    if (req.query.minQuantity !== undefined && req.query.minQuantity !== "") {
      const minQty = Number(req.query.minQuantity);
      if (!Number.isFinite(minQty) || minQty < 0) {
        return res.status(400).json({ error: "Minimum quantity filter must be valid." });
      }
      filter.quantity = { ...filter.quantity, $gte: minQty };
    }
    if (req.query.maxQuantity !== undefined && req.query.maxQuantity !== "") {
      const maxQty = Number(req.query.maxQuantity);
      if (!Number.isFinite(maxQty) || maxQty <= 0) {
        return res.status(400).json({ error: "Maximum quantity filter must be valid." });
      }
      filter.quantity = { ...filter.quantity, $lte: maxQty };
    }

    const totalItems = await BuyerRequirement.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    const [docs, myProducts] = await Promise.all([
      BuyerRequirement.find(filter)
        .populate({ path: "buyerId", select: "name location buyerType" })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Product.find({
        farmerId: req.user._id,
        availability: "available",
        quantity: { $gt: 0 },
      }).select("productName category unit quantity pricePerUnit availability"),
    ]);

    const reqIds = docs.map((d) => d._id);
    const myResponses =
      reqIds.length > 0
        ? await RequirementResponse.find({
            requirementId: { $in: reqIds },
            farmerId: req.user._id,
          }).populate({
            path: "productId",
            select: "productName unit pricePerUnit quantity availability",
          })
        : [];

    const myResponseMap = new Map(
      myResponses.map((r) => [r.requirementId.toString(), r.toSafeJSON()])
    );

    let matchingCount = 0;
    const requirements = docs.map((d) => {
      const json = d.toSafeJSON();
      const neededQty = json.remainingQuantity > 0 ? json.remainingQuantity : json.quantity;
      const matchingProducts = myProducts
        .filter((p) => productMatchesRequirement(p, d, neededQty))
        .map((p) => p._id.toString());
      const matchesMyProducts = matchingProducts.length > 0;
      if (matchesMyProducts) matchingCount += 1;

      const myResponse = myResponseMap.get(json.id) || null;
      if (lite) {
        return {
          id: json.id,
          buyer: json.buyer,
          productName: json.productName,
          category: json.category,
          quantity: json.quantity,
          remainingQuantity: json.remainingQuantity,
          unit: json.unit,
          maxPricePerUnit: json.maxPricePerUnit,
          location: json.location,
          neededBy: json.neededBy,
          expiresAt: json.expiresAt,
          status: json.status,
          matchesMyProducts,
          matchingProductIds: matchingProducts,
          myResponse,
        };
      }
      return {
        ...json,
        matchesMyProducts,
        matchingProductIds: matchingProducts,
        myResponse,
      };
    });

    return res.status(200).json({
      requirements,
      pagination: { page, limit, totalItems, totalPages },
      summary: { totalOpenCount: totalItems, matchingCount },
    });
  } catch {
    return res.status(500).json({ error: "Could not load buyer requirements." });
  }
}

export async function getOpenRequirementForFarmer(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: "Requirement not found." });
  }

  try {
    await expireStaleRequirementsBeforeQuery();

    const doc = await BuyerRequirement.findById(id).populate({
      path: "buyerId",
      select: "name location buyerType",
    });
    if (!doc) {
      return res.status(404).json({ error: "Requirement not found." });
    }

    const myResponseDoc = await RequirementResponse.findOne({
      requirementId: doc._id,
      farmerId: req.user._id,
    })
      .sort({ createdAt: -1 })
      .populate({
        path: "productId",
        select: "productName unit pricePerUnit quantity availability",
      });

    if (doc.status !== "open" && !myResponseDoc) {
      return res.status(404).json({ error: "This requirement is no longer open." });
    }

    const myProducts = await Product.find({
      farmerId: req.user._id,
      availability: "available",
      quantity: { $gt: 0 },
    }).select("productName category unit quantity pricePerUnit availability");

    const json = doc.toSafeJSON();
    const neededQty = json.remainingQuantity > 0 ? json.remainingQuantity : json.quantity;
    const matchingProductIds = myProducts
      .filter((p) => productMatchesRequirement(p, doc, neededQty))
      .map((p) => p._id.toString());

    return res.status(200).json({
      requirement: {
        ...json,
        matchesMyProducts: matchingProductIds.length > 0,
        matchingProductIds,
      },
      myResponse: myResponseDoc ? myResponseDoc.toSafeJSON() : null,
    });
  } catch {
    return res.status(500).json({ error: "Could not load requirement details." });
  }
}

export async function listMyRequirementResponses(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const filter = { farmerId: req.user._id };
    if (typeof req.query.status === "string" && req.query.status.trim() !== "") {
      const status = req.query.status.trim();
      if (!ALLOWED_RESPONSE_STATUSES.includes(status)) {
        return res.status(400).json({ error: "Invalid response status filter." });
      }
      filter.status = status;
    }

    const responses = await RequirementResponse.find(filter)
      .populate([
        {
          path: "requirementId",
          populate: { path: "buyerId", select: "name location buyerType" },
        },
        { path: "farmerId", select: "name location" },
        {
          path: "productId",
          select: "productName category unit pricePerUnit quantity availability images location",
        },
      ])
      .sort({ createdAt: -1 });

    return res.status(200).json({
      responses: responses.map((r) => r.toSafeJSON()),
    });
  } catch {
    return res.status(500).json({ error: "Could not load your responses." });
  }
}

export async function respondToRequirement(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: "Requirement not found." });
  }

  const validation = validateRequirementResponseInput(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  const { productId, quantityOffered, message, source } = validation.data;

  try {
    const result = await submitFarmerRequirementResponse({
      farmerId: req.user._id,
      requirementId: id,
      productId,
      quantityOffered,
      pricePerUnit: validation.data.pricePerUnit,
      message,
      source,
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.status(201).json({ response: result.response.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not submit your response." });
  }
}

export async function withdrawMyRequirementResponse(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const { responseId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(responseId)) {
    return res.status(404).json({ error: "Response not found." });
  }

  try {
    const existing = await RequirementResponse.findById(responseId);
    if (!existing) {
      return res.status(404).json({ error: "Response not found." });
    }
    if (existing.farmerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: "You do not have permission to withdraw this response.",
      });
    }

    const updated = await RequirementResponse.findOneAndUpdate(
      { _id: existing._id, farmerId: req.user._id, status: "farmer_responded" },
      { $set: { status: "withdrawn" } },
      { new: true }
    ).populate([
      {
        path: "requirementId",
        populate: { path: "buyerId", select: "name location buyerType" },
      },
      { path: "farmerId", select: "name location" },
      {
        path: "productId",
        select: "productName category unit pricePerUnit quantity availability images location",
      },
    ]);

    if (!updated) {
      return res.status(409).json({
        error: "Only pending responses can be withdrawn.",
      });
    }

    return res.status(200).json({ response: updated.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not withdraw response." });
  }
}
