import BuyerRequirement from "../models/BuyerRequirement.js";
import RequirementResponse, {
  ACTIVE_RESPONSE_STATUSES,
} from "../models/RequirementResponse.js";
import Product from "../models/Product.js";
import { notify } from "./notificationService.js";

export function getRemainingQuantity(reqDoc) {
  const approved = Number(reqDoc?.approvedQuantity || 0);
  const total = Number(reqDoc?.quantity || 0);
  return Math.max(0, Math.round((total - approved) * 100) / 100);
}

export function productMatchesRequirement(product, requirement, minNeededQty) {
  if (!product || product.availability !== "available") return false;
  if (product.unit !== requirement.unit) return false;
  if (Number(product.quantity) < minNeededQty) return false;

  if (product.category === requirement.category) return true;

  const prodName = String(product.productName || "").trim().toLowerCase();
  const reqName = String(requirement.productName || "").trim().toLowerCase();
  if (!prodName || !reqName) return false;

  if (prodName.includes(reqName) || reqName.includes(prodName)) return true;

  const reqWords = reqName.split(/\s+/).filter((w) => w.length >= 3);
  return reqWords.some((w) => prodName.includes(w));
}

export async function expireStaleRequirementsBeforeQuery() {
  try {
    await BuyerRequirement.updateMany(
      { status: "open", expiresAt: { $lte: new Date() } },
      { $set: { status: "closed" } }
    );
  } catch {
    // Non-fatal
  }
}

/**
 * Shared Step A service to submit a farmer response to a buyer requirement
 * (used by both REST controller and Telephone Assistant).
 */
export async function submitFarmerRequirementResponse({
  farmerId,
  requirementId,
  productId,
  quantityOffered,
  pricePerUnit = null,
  message = "",
  source = "app",
}) {
  await expireStaleRequirementsBeforeQuery();

  const requirement = await BuyerRequirement.findById(requirementId);
  if (!requirement) {
    return { ok: false, status: 404, error: "Requirement not found." };
  }
  if (requirement.buyerId.toString() === farmerId.toString()) {
    return { ok: false, status: 400, error: "You cannot respond to your own requirement." };
  }
  if (requirement.status !== "open" || requirement.expiresAt <= new Date()) {
    return { ok: false, status: 409, error: "This requirement is no longer open." };
  }

  const product = await Product.findById(productId);
  if (!product) {
    return { ok: false, status: 404, error: "Selected product not found." };
  }
  if (product.farmerId.toString() !== farmerId.toString()) {
    return {
      ok: false,
      status: 403,
      error: "You can only respond using your own listed products.",
    };
  }
  if (product.availability !== "available" || product.quantity <= 0) {
    return {
      ok: false,
      status: 400,
      error: "Selected product is not currently available.",
    };
  }
  if (product.unit !== requirement.unit) {
    return {
      ok: false,
      status: 400,
      error: `Please pick a product listed in ${requirement.unit}.`,
    };
  }

  const remaining = getRemainingQuantity(requirement);
  if (remaining <= 0) {
    return { ok: false, status: 409, error: "This requirement is already fulfilled." };
  }
  if (quantityOffered > remaining) {
    return {
      ok: false,
      status: 400,
      error: `Offered quantity cannot exceed the required amount (${remaining} ${requirement.unit}).`,
    };
  }
  if (quantityOffered > product.quantity) {
    return {
      ok: false,
      status: 400,
      error: `Offered quantity cannot exceed your available stock (${product.quantity} ${product.unit}).`,
    };
  }

  const existingActive = await RequirementResponse.findOne({
    requirementId: requirement._id,
    farmerId,
    status: { $in: ACTIVE_RESPONSE_STATUSES },
  });
  if (existingActive) {
    return {
      ok: false,
      status: 409,
      error: "You have already submitted an active response for this requirement.",
    };
  }

  const finalPrice =
    pricePerUnit !== null && pricePerUnit !== undefined
      ? pricePerUnit
      : product.pricePerUnit;

  try {
    const created = await RequirementResponse.create({
      requirementId: requirement._id,
      farmerId,
      productId: product._id,
      quantityOffered,
      pricePerUnit: finalPrice,
      message,
      source: source === "voice_call" ? "voice_call" : "app",
      status: "farmer_responded",
    });

    await created.populate([
      {
        path: "requirementId",
        populate: { path: "buyerId", select: "name location buyerType" },
      },
      { path: "farmerId", select: "name location" },
      {
        path: "productId",
        select:
          "productName category unit pricePerUnit quantity availability images location",
      },
    ]);

    await notify(
      requirement.buyerId,
      "requirement_response",
      {
        requirementId: requirement._id.toString(),
        responseId: created._id.toString(),
        productName: requirement.productName,
        quantity: quantityOffered,
        unit: requirement.unit,
        price: finalPrice,
      },
      {
        actorUserId: farmerId,
        link: `/buyer/requirements/${requirement._id}`,
      }
    );

    return { ok: true, status: 201, response: created };
  } catch (err) {
    if (err?.code === 11000) {
      return {
        ok: false,
        status: 409,
        error: "You have already submitted an active response for this requirement.",
      };
    }
    return { ok: false, status: 500, error: "Could not submit your response." };
  }
}

/**
 * Loads open requirements matching the farmer's available products (excluding ones already responded actively).
 */
export async function listMatchedOpenRequirementsForVoice(farmerId) {
  await expireStaleRequirementsBeforeQuery();
  const now = new Date();
  const [openReqs, myProducts, activeResp] = await Promise.all([
    BuyerRequirement.find({
      status: "open",
      expiresAt: { $gt: now },
      buyerId: { $ne: farmerId },
    })
      .populate({ path: "buyerId", select: "name location" })
      .sort({ createdAt: -1 })
      .limit(30),
    Product.find({
      farmerId,
      availability: "available",
      quantity: { $gt: 0 },
    }),
    RequirementResponse.find({
      farmerId,
      status: { $in: ACTIVE_RESPONSE_STATUSES },
    }).select("requirementId"),
  ]);

  const respondedReqIds = new Set(activeResp.map((r) => r.requirementId.toString()));
  const matched = [];
  for (const reqDoc of openReqs) {
    if (respondedReqIds.has(reqDoc._id.toString())) continue;
    const rem = getRemainingQuantity(reqDoc);
    if (rem <= 0) continue;
    const matchingProducts = myProducts.filter((p) =>
      productMatchesRequirement(p, reqDoc, rem)
    );
    if (matchingProducts.length > 0) {
      matched.push({
        requirement: reqDoc,
        remainingQuantity: rem,
        matchingProducts,
      });
    }
  }
  return matched;
}
