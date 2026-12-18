import mongoose from "mongoose";
import { ALLOWED_CATEGORIES, ALLOWED_UNITS } from "./Product.js";

export const ALLOWED_REQUIREMENT_STATUSES = ["open", "closed", "fulfilled"];

const buyerRequirementSchema = new mongoose.Schema(
  {
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    productName: {
      type: String,
      required: [true, "Crop / product name is required"],
      trim: true,
      minlength: [2, "Product name must be at least 2 characters"],
      maxlength: [120, "Product name cannot exceed 120 characters"],
    },
    category: {
      type: String,
      required: true,
      enum: ALLOWED_CATEGORIES,
      default: "grains",
    },
    quantity: {
      type: Number,
      required: [true, "Quantity is required"],
      min: [0.01, "Quantity must be greater than 0"],
    },
    approvedQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    unit: {
      type: String,
      required: [true, "Unit is required"],
      enum: ALLOWED_UNITS,
    },
    maxPricePerUnit: {
      type: Number,
      default: null,
      min: [0.01, "Maximum price must be greater than 0"],
    },
    qualityNote: {
      type: String,
      trim: true,
      maxlength: [200, "Quality note cannot exceed 200 characters"],
      default: "",
    },
    neededBy: {
      type: Date,
      default: null,
    },
    location: {
      type: String,
      required: [true, "Location is required"],
      trim: true,
      minlength: [2, "Location must be at least 2 characters"],
      maxlength: [120, "Location cannot exceed 120 characters"],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, "Notes cannot exceed 500 characters"],
      default: "",
    },
    status: {
      type: String,
      enum: ALLOWED_REQUIREMENT_STATUSES,
      default: "open",
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

buyerRequirementSchema.index({ buyerId: 1, status: 1, createdAt: -1 });
buyerRequirementSchema.index({ status: 1, expiresAt: 1, createdAt: -1 });
buyerRequirementSchema.index({ status: 1, category: 1, createdAt: -1 });

buyerRequirementSchema.methods.toSafeJSON = function toSafeJSON() {
  const buyer =
    this.buyerId && typeof this.buyerId === "object" && this.buyerId._id
      ? {
          id: this.buyerId._id.toString(),
          name: this.buyerId.name,
          location: this.buyerId.location,
          buyerType: this.buyerId.buyerType || "individual",
        }
      : { id: this.buyerId?.toString?.() || null };

  const approvedQty = Number(this.approvedQuantity || 0);
  const remainingQuantity = Math.max(
    0,
    Math.round((this.quantity - approvedQty) * 100) / 100
  );

  return {
    id: this._id.toString(),
    buyerId: buyer.id,
    buyer,
    productName: this.productName,
    category: this.category,
    quantity: this.quantity,
    approvedQuantity: approvedQty,
    remainingQuantity,
    unit: this.unit,
    maxPricePerUnit: this.maxPricePerUnit ?? null,
    qualityNote: this.qualityNote || "",
    neededBy: this.neededBy || null,
    location: this.location,
    notes: this.notes || "",
    status: this.status,
    expiresAt: this.expiresAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const BuyerRequirement = mongoose.model("BuyerRequirement", buyerRequirementSchema);

export default BuyerRequirement;
