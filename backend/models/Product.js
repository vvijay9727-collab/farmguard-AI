import mongoose from "mongoose";

export const ALLOWED_CATEGORIES = [
  "grains",
  "vegetables",
  "fruits",
  "pulses",
  "spices",
  "oilseeds",
  "other",
];

export const ALLOWED_UNITS = ["kg", "quintal", "tonne"];

export const ALLOWED_AVAILABILITY = ["available", "unavailable", "sold_out"];

const productSchema = new mongoose.Schema(
  {
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Farmer ID is required"],
      index: true,
    },
    farmId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Farm",
      default: null,
    },
    cropId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Crop",
      default: null,
    },
    productName: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      minlength: [2, "Product name must be at least 2 characters"],
      maxlength: [120, "Product name cannot exceed 120 characters"],
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: {
        values: ALLOWED_CATEGORIES,
        message: "Invalid product category",
      },
      default: "grains",
    },
    variety: {
      type: String,
      trim: true,
      maxlength: [100, "Variety cannot exceed 100 characters"],
      default: "",
    },
    description: {
      type: String,
      trim: true,
      maxlength: [600, "Description cannot exceed 600 characters"],
      default: "",
    },
    images: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 5,
        message: "You can upload a maximum of 5 images per product.",
      },
    },
    quantity: {
      type: Number,
      required: [true, "Quantity is required"],
      min: [0.01, "Quantity must be greater than 0"],
    },
    unit: {
      type: String,
      required: [true, "Unit is required"],
      enum: {
        values: ALLOWED_UNITS,
        message: "Unit must be 'kg', 'quintal', or 'tonne'",
      },
      default: "quintal",
    },
    pricePerUnit: {
      type: Number,
      required: [true, "Price per unit is required"],
      min: [0.01, "Price per unit must be greater than 0"],
    },
    quality: {
      type: String,
      trim: true,
      maxlength: [80, "Quality/grade cannot exceed 80 characters"],
      default: "",
    },
    harvestDate: {
      type: Date,
      required: [true, "Harvest date is required"],
    },
    location: {
      type: String,
      required: [true, "Location is required"],
      trim: true,
      minlength: [2, "Location must be at least 2 characters"],
      maxlength: [150, "Location cannot exceed 150 characters"],
    },
    availability: {
      type: String,
      required: [true, "Availability status is required"],
      enum: {
        values: ALLOWED_AVAILABILITY,
        message: "Availability must be 'available', 'unavailable', or 'sold_out'",
      },
      default: "available",
    },
    source: {
      type: String,
      enum: ["app", "voice_call"],
      default: "app",
    },
    agmarkNumber: {
      type: String,
      trim: true,
      maxlength: [30, "AGMARK number cannot exceed 30 characters"],
      default: "",
    },
    agmarkStatus: {
      type: String,
      enum: ["none", "not_verified"],
      default: "none",
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for buyer marketplace search, filtering, and sorting
productSchema.index({ availability: 1, quantity: 1, createdAt: -1 });
productSchema.index({ availability: 1, category: 1, pricePerUnit: 1 });
productSchema.index({ productName: 1, location: 1 });

productSchema.methods.toSafeJSON = function toSafeJSON() {
  const populatedFarm =
    this.farmId && typeof this.farmId === "object" && this.farmId._id
      ? {
          id: this.farmId._id.toString(),
          farmName: this.farmId.farmName,
          location: this.farmId.location,
        }
      : null;

  const populatedCrop =
    this.cropId && typeof this.cropId === "object" && this.cropId._id
      ? {
          id: this.cropId._id.toString(),
          cropName: this.cropId.cropName,
          variety: this.cropId.variety,
        }
      : null;

  return {
    id: this._id.toString(),
    farmerId: this.farmerId.toString(),
    farmId: populatedFarm
      ? populatedFarm.id
      : this.farmId
        ? this.farmId.toString()
        : null,
    farm: populatedFarm,
    cropId: populatedCrop
      ? populatedCrop.id
      : this.cropId
        ? this.cropId.toString()
        : null,
    crop: populatedCrop,
    productName: this.productName,
    category: this.category,
    variety: this.variety || "",
    description: this.description || "",
    images: this.images || [],
    quantity: this.quantity,
    unit: this.unit,
    pricePerUnit: this.pricePerUnit,
    quality: this.quality || "",
    harvestDate: this.harvestDate,
    location: this.location,
    availability: this.availability,
    source: this.source || "app",
    agmarkNumber: this.agmarkNumber || "",
    agmarkStatus: this.agmarkStatus || "none",
    version: this.version ?? 1,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Product = mongoose.model("Product", productSchema);

export default Product;
