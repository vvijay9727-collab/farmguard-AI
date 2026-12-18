import mongoose from "mongoose";

export const ALLOWED_AREA_UNITS = ["acre", "hectare"];

const farmSchema = new mongoose.Schema(
  {
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Farmer ID is required"],
      index: true,
    },
    farmName: {
      type: String,
      required: [true, "Farm name is required"],
      trim: true,
      minlength: [2, "Farm name must be at least 2 characters"],
      maxlength: [120, "Farm name cannot exceed 120 characters"],
    },
    location: {
      type: String,
      required: [true, "Farm location is required"],
      trim: true,
      minlength: [2, "Location must be at least 2 characters"],
      maxlength: [150, "Location cannot exceed 150 characters"],
    },
    area: {
      type: Number,
      required: [true, "Farm area is required"],
      min: [0.01, "Area must be greater than 0"],
    },
    areaUnit: {
      type: String,
      required: [true, "Area unit is required"],
      enum: {
        values: ALLOWED_AREA_UNITS,
        message: "Area unit must be 'acre' or 'hectare'",
      },
      default: "acre",
    },
    latitude: {
      type: Number,
      min: [-90, "Latitude must be between -90 and 90"],
      max: [90, "Latitude must be between -90 and 90"],
      default: null,
    },
    longitude: {
      type: Number,
      min: [-180, "Longitude must be between -180 and 180"],
      max: [180, "Longitude must be between -180 and 180"],
      default: null,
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

farmSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    farmerId: this.farmerId.toString(),
    farmName: this.farmName,
    location: this.location,
    area: this.area,
    areaUnit: this.areaUnit,
    latitude: this.latitude ?? null,
    longitude: this.longitude ?? null,
    version: this.version ?? 1,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Farm = mongoose.model("Farm", farmSchema);

export default Farm;
