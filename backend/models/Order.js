import mongoose from "mongoose";
import { ALLOWED_UNITS } from "./Product.js";

export const ALLOWED_ORDER_STATUSES = [
  "accepted",
  "collection_scheduled",
  "ready_for_pickup",
  "in_transit",
  "completed",
  "cancelled",
];

export const FORWARD_ORDER_PROGRESSION = [
  "accepted",
  "collection_scheduled",
  "ready_for_pickup",
  "in_transit",
  "completed",
];

export const ALLOWED_PAYMENT_STATUSES = ["pending", "marked_paid_by_farmer"];

export const ALLOWED_COLLECTION_METHODS = [
  "buyer_pickup",
  "farmer_delivery",
  "other",
];

const orderSchema = new mongoose.Schema(
  {
    purchaseRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PurchaseRequest",
      default: null,
    },
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BuyerRequirement",
      default: null,
    },
    requirementResponseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RequirementResponse",
      default: null,
    },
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
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [0.01, "Quantity must be greater than 0"],
    },
    unit: {
      type: String,
      required: true,
      enum: ALLOWED_UNITS,
    },
    agreedPricePerUnit: {
      type: Number,
      required: true,
      min: [0.01, "Agreed price must be greater than 0"],
    },
    totalAmount: {
      type: Number,
      required: true,
      min: [0.01, "Total amount must be greater than 0"],
    },
    paymentMethod: {
      type: String,
      enum: ["offline"],
      default: "offline",
    },
    paymentStatus: {
      type: String,
      enum: ALLOWED_PAYMENT_STATUSES,
      default: "pending",
    },
    status: {
      type: String,
      enum: ALLOWED_ORDER_STATUSES,
      default: "accepted",
    },
    stockRestored: {
      type: Boolean,
      default: false,
    },
    collectionReminderSentAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: String,
      enum: ["buyer", "farmer", null],
      default: null,
    },
    contactConsent: {
      farmerShared: { type: Boolean, default: false },
      buyerShared: { type: Boolean, default: false },
    },
    collectionDetails: {
      method: {
        type: String,
        enum: [...ALLOWED_COLLECTION_METHODS, null],
        default: null,
      },
      scheduledAt: {
        type: Date,
        default: null,
      },
      place: {
        type: String,
        trim: true,
        maxlength: [200, "Collection place cannot exceed 200 characters"],
        default: "",
      },
      notes: {
        type: String,
        trim: true,
        maxlength: [400, "Collection notes cannot exceed 400 characters"],
        default: "",
      },
      proposedBy: {
        type: String,
        enum: ["buyer", "farmer", null],
        default: null,
      },
      confirmedBy: {
        type: String,
        enum: ["buyer", "farmer", null],
        default: null,
      },
      confirmedAt: {
        type: Date,
        default: null,
      },
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index(
  { purchaseRequestId: 1 },
  {
    unique: true,
    partialFilterExpression: { purchaseRequestId: { $type: "objectId" } },
  }
);
orderSchema.index(
  { requirementResponseId: 1 },
  {
    unique: true,
    partialFilterExpression: { requirementResponseId: { $type: "objectId" } },
  }
);
orderSchema.index({ farmerId: 1, status: 1, createdAt: -1 });
orderSchema.index({ buyerId: 1, status: 1, createdAt: -1 });

orderSchema.methods.toSafeJSON = function toSafeJSON() {
  const farmerShared = Boolean(this.contactConsent?.farmerShared);
  const buyerShared = Boolean(this.contactConsent?.buyerShared);

  const buyer =
    this.buyerId && typeof this.buyerId === "object" && this.buyerId._id
      ? {
          id: this.buyerId._id.toString(),
          name: this.buyerId.name,
          location: this.buyerId.location,
          buyerType: this.buyerId.buyerType || "individual",
          ...(buyerShared && this.buyerId.mobile
            ? { mobile: this.buyerId.mobile }
            : {}),
        }
      : { id: this.buyerId?.toString?.() || null };

  const farmer =
    this.farmerId && typeof this.farmerId === "object" && this.farmerId._id
      ? {
          id: this.farmerId._id.toString(),
          name: this.farmerId.name,
          location: this.farmerId.location,
          ...(farmerShared && this.farmerId.mobile
            ? { mobile: this.farmerId.mobile }
            : {}),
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
          location: this.productId.location,
        }
      : { id: this.productId?.toString?.() || null };

  return {
    id: this._id.toString(),
    purchaseRequestId: this.purchaseRequestId
      ? this.purchaseRequestId.toString()
      : null,
    requirementId: this.requirementId ? this.requirementId.toString() : null,
    requirementResponseId: this.requirementResponseId
      ? this.requirementResponseId.toString()
      : null,
    buyer,
    farmer,
    product,
    productName: this.productName,
    quantity: this.quantity,
    unit: this.unit,
    agreedPricePerUnit: this.agreedPricePerUnit,
    totalAmount: this.totalAmount,
    paymentMethod: this.paymentMethod,
    paymentStatus: this.paymentStatus,
    status: this.status,
    cancelledBy: this.cancelledBy || null,
    contactConsent: {
      farmerShared,
      buyerShared,
    },
    collectionDetails: {
      method: this.collectionDetails?.method || null,
      scheduledAt: this.collectionDetails?.scheduledAt || null,
      place: this.collectionDetails?.place || "",
      notes: this.collectionDetails?.notes || "",
      proposedBy: this.collectionDetails?.proposedBy || null,
      confirmedBy: this.collectionDetails?.confirmedBy || null,
      confirmedAt: this.collectionDetails?.confirmedAt || null,
    },
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Order = mongoose.model("Order", orderSchema);

export default Order;
