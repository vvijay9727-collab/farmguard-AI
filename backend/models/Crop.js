import mongoose from "mongoose";

export const ALLOWED_CROP_STATUSES = ["growing", "harvested"];

const cropSchema = new mongoose.Schema(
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
    cropName: {
      type: String,
      required: [true, "Crop name is required"],
      trim: true,
      minlength: [2, "Crop name must be at least 2 characters"],
      maxlength: [100, "Crop name cannot exceed 100 characters"],
    },
    variety: {
      type: String,
      trim: true,
      maxlength: [100, "Variety cannot exceed 100 characters"],
      default: "",
    },
    plantingDate: {
      type: Date,
      required: [true, "Planting date is required"],
    },
    expectedHarvestDate: {
      type: Date,
      required: [true, "Expected harvest date is required"],
    },
    status: {
      type: String,
      required: [true, "Crop status is required"],
      enum: {
        values: ALLOWED_CROP_STATUSES,
        message: "Status must be 'growing' or 'harvested'",
      },
      default: "growing",
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, "Notes cannot exceed 500 characters"],
      default: "",
    },
    harvestReminderSentForDate: {
      type: Date,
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

cropSchema.methods.toSafeJSON = function toSafeJSON() {
  const populatedFarm =
    this.farmId && typeof this.farmId === "object" && this.farmId._id
      ? {
          id: this.farmId._id.toString(),
          farmName: this.farmId.farmName,
          location: this.farmId.location,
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
    cropName: this.cropName,
    variety: this.variety || "",
    plantingDate: this.plantingDate,
    expectedHarvestDate: this.expectedHarvestDate,
    status: this.status,
    notes: this.notes || "",
    version: this.version ?? 1,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Crop = mongoose.model("Crop", cropSchema);

export default Crop;
