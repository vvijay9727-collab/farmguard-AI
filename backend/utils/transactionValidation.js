import mongoose from "mongoose";

export function validateCreateRequestInput(body = {}) {
  const errors = [];

  const productId =
    typeof body.productId === "string" ? body.productId.trim() : "";
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    errors.push("Valid product ID is required.");
  }

  const quantity = Number(body.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.push("Requested quantity must be greater than 0.");
  }

  const proposedPrice = Number(body.proposedPrice);
  if (!Number.isFinite(proposedPrice) || proposedPrice <= 0) {
    errors.push("Proposed price per unit must be greater than 0.");
  }

  const message =
    typeof body.message === "string" ? body.message.trim() : "";
  if (message.length > 400) {
    errors.push("Message cannot exceed 400 characters.");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      productId,
      quantity,
      proposedPrice,
      message,
    },
  };
}

export function validateCounterOfferInput(body = {}, latestOffer = {}) {
  const errors = [];

  const rawPrice =
    body.pricePerUnit !== undefined && body.pricePerUnit !== ""
      ? Number(body.pricePerUnit)
      : latestOffer.pricePerUnit;
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
    errors.push("Offered price per unit must be greater than 0.");
  }

  const rawQuantity =
    body.quantity !== undefined && body.quantity !== ""
      ? Number(body.quantity)
      : latestOffer.quantity;
  if (!Number.isFinite(rawQuantity) || rawQuantity <= 0) {
    errors.push("Offered quantity must be greater than 0.");
  }

  const message =
    typeof body.message === "string" ? body.message.trim() : "";
  if (message.length > 400) {
    errors.push("Message cannot exceed 400 characters.");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      pricePerUnit: rawPrice,
      quantity: rawQuantity,
      message,
    },
  };
}
