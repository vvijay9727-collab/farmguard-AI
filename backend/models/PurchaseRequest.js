import mongoose from "mongoose";
import { ALLOWED_UNITS } from "./Product.js";

export const ALLOWED_REQUEST_STATUSES = [
  "pending",
  "offer_received",
  "negotiation",
  "accepted",
  "rejected",
  "cancelled",
];

export const OPEN_REQUEST_STATUSES = [
  "pending",
  "offer_received",
  "negotiation",
];

const offerSubSchema = new mongoose.Schema(
  {
    by: {
      type: String,
      required: true,
      enum: ["buyer", "farmer"],
    },
    pricePerUnit: {
      type: Number,
      required: true,
      min: [0.01, "Offered price must be greater than 0"],
    },
    quantity: {
      type: Number,
      required: true,
      min: [0.01, "Offered quantity must be greater than 0"],
    },
    message: {
      type: String,
      trim: true,
      maxlength: [400, "Message cannot exceed 400 characters"],
      default: "",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const purchaseRequestSchema = new mongoose.Schema(
  {
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    requestedQuantity: {
      type: Number,
      required: true,
      min: [0.01, "Requested quantity must be greater than 0"],
    },
    unit: {
      type: String,
      required: true,
      enum: ALLOWED_UNITS,
    },
    listedPrice: {
      type: Number,
      required: true,
      min: [0.01, "Listed price must be greater than 0"],
    },
    offers: {
      type: [offerSubSchema],
      default: [],
    },
    status: {
      type: String,
      required: true,
      enum: ALLOWED_REQUEST_STATUSES,
      default: "pending",
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: [300, "Rejection reason cannot exceed 300 characters"],
      default: "",
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

purchaseRequestSchema.index({ buyerId: 1, productId: 1, status: 1 });
purchaseRequestSchema.index({ farmerId: 1, status: 1, createdAt: -1 });
purchaseRequestSchema.index({ buyerId: 1, status: 1, createdAt: -1 });

purchaseRequestSchema.methods.toSafeJSON = function toSafeJSON() {
  const buyer =
    this.buyerId && typeof this.buyerId === "object" && this.buyerId._id
      ? {
          id: this.buyerId._id.toString(),
          name: this.buyerId.name,
          location: this.buyerId.location,
          buyerType: this.buyerId.buyerType || "individual",
        }
      : { id: this.buyerId?.toString?.() || null };

  const farmer =
    this.farmerId && typeof this.farmerId === "object" && this.farmerId._id
      ? {
          id: this.farmerId._id.toString(),
          name: this.farmerId.name,
          location: this.farmerId.location,
        }
      : { id: this.farmerId?.toString?.() || null };

  const product =
    this.productId && typeof this.productId === "object" && this.productId._id
      ? {
          id: this.productId._id.toString(),
          productName: this.productId.productName,
          firstImage:
            Array.isArray(this.productId.images) &&
            this.productId.images.length > 0
              ? this.productId.images[0]
              : null,
          category: this.productId.category,
          unit: this.productId.unit,
          currentPricePerUnit: this.productId.pricePerUnit,
          currentQuantity: this.productId.quantity,
          availability: this.productId.availability,
        }
      : { id: this.productId?.toString?.() || null };

  const offers = (this.offers || []).map((offer) => ({
    id: offer._id?.toString?.() || null,
    by: offer.by,
    pricePerUnit: offer.pricePerUnit,
    quantity: offer.quantity,
    message: offer.message || "",
    createdAt: offer.createdAt,
  }));

  const latestOffer = offers.length > 0 ? offers[offers.length - 1] : null;

  return {
    id: this._id.toString(),
    buyer,
    farmer,
    product,
    requestedQuantity: this.requestedQuantity,
    unit: this.unit,
    listedPrice: this.listedPrice,
    offers,
    latestOffer,
    status: this.status,
    rejectionReason: this.rejectionReason || "",
    orderId: this.orderId ? this.orderId.toString() : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const PurchaseRequest = mongoose.model(
  "PurchaseRequest",
  purchaseRequestSchema
);

export default PurchaseRequest;
