import mongoose from "mongoose";

export const ALLOWED_RESPONSE_STATUSES = [
  "farmer_responded",
  "buyer_approved",
  "buyer_rejected",
  "withdrawn",
  "cancelled",
];

export const ACTIVE_RESPONSE_STATUSES = ["farmer_responded", "buyer_approved"];

const requirementResponseSchema = new mongoose.Schema(
  {
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BuyerRequirement",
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
      required: [true, "Your listed product is required"],
    },
    quantityOffered: {
      type: Number,
      required: [true, "Offered quantity is required"],
      min: [0.01, "Offered quantity must be greater than 0"],
    },
    pricePerUnit: {
      type: Number,
      required: [true, "Price per unit is required"],
      min: [0.01, "Price per unit must be greater than 0"],
    },
    message: {
      type: String,
      trim: true,
      maxlength: [500, "Message cannot exceed 500 characters"],
      default: "",
    },
    source: {
      type: String,
      enum: ["app", "voice_call"],
      default: "app",
    },
    status: {
      type: String,
      enum: ALLOWED_RESPONSE_STATUSES,
      default: "farmer_responded",
      index: true,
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

// Prevent the same farmer from holding two active responses on the same requirement.
requirementResponseSchema.index(
  { requirementId: 1, farmerId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["farmer_responded", "buyer_approved"] },
    },
  }
);
requirementResponseSchema.index({ farmerId: 1, status: 1, createdAt: -1 });

requirementResponseSchema.methods.toSafeJSON = function toSafeJSON() {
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
          category: this.productId.category,
          unit: this.productId.unit,
          pricePerUnit: this.productId.pricePerUnit,
          quantity: this.productId.quantity,
          availability: this.productId.availability,
          location: this.productId.location,
          firstImage:
            Array.isArray(this.productId.images) &&
            this.productId.images.length > 0
              ? this.productId.images[0]
              : null,
        }
      : { id: this.productId?.toString?.() || null };

  const requirement =
    this.requirementId &&
    typeof this.requirementId === "object" &&
    this.requirementId._id
      ? typeof this.requirementId.toSafeJSON === "function"
        ? this.requirementId.toSafeJSON()
        : {
            id: this.requirementId._id.toString(),
            productName: this.requirementId.productName,
            quantity: this.requirementId.quantity,
            unit: this.requirementId.unit,
            status: this.requirementId.status,
            location: this.requirementId.location,
          }
      : null;

  return {
    id: this._id.toString(),
    requirementId:
      this.requirementId?._id?.toString?.() ||
      this.requirementId?.toString?.() ||
      null,
    ...(requirement ? { requirement } : {}),
    farmerId: farmer.id,
    farmer,
    productId: product.id,
    product,
    quantityOffered: this.quantityOffered,
    pricePerUnit: this.pricePerUnit,
    totalAmount:
      Math.round(this.quantityOffered * this.pricePerUnit * 100) / 100,
    message: this.message || "",
    source: this.source || "app",
    status: this.status,
    orderId: this.orderId ? this.orderId.toString() : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const RequirementResponse = mongoose.model(
  "RequirementResponse",
  requirementResponseSchema
);

export default RequirementResponse;
