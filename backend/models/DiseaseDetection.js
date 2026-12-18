import mongoose from "mongoose";

export const ALLOWED_SEVERITY = ["low", "medium", "high", "unknown"];
export const ALLOWED_CONFIDENCE = ["low", "medium", "high"];
export const ALLOWED_DISEASE_LANGUAGES = ["te", "hi", "en"];

const diseaseDetectionSchema = new mongoose.Schema(
  {
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Private filename/path inside backend/private_uploads/disease (NEVER served statically, NEVER base64 in DB)
    imagePath: {
      type: String,
      required: true,
      trim: true,
    },
    cropName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    diseaseName: {
      type: String,
      trim: true,
      maxlength: 160,
      default: "",
    },
    isHealthy: {
      type: Boolean,
      required: true,
      default: false,
    },
    symptoms: {
      type: [String],
      default: [],
    },
    severity: {
      type: String,
      enum: ALLOWED_SEVERITY,
      required: true,
      default: "unknown",
    },
    confidence: {
      type: String,
      enum: ALLOWED_CONFIDENCE,
      required: true,
      default: "low",
    },
    treatment: {
      type: [String],
      default: [],
    },
    prevention: {
      type: [String],
      default: [],
    },
    expertAdvice: {
      type: String,
      trim: true,
      maxlength: 600,
      default: "",
    },
    needsMoreImages: {
      type: Boolean,
      default: false,
    },
    moreImagesReason: {
      type: String,
      trim: true,
      maxlength: 350,
      default: "",
    },
    language: {
      type: String,
      enum: ALLOWED_DISEASE_LANGUAGES,
      required: true,
      default: "en",
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

diseaseDetectionSchema.index({ farmerId: 1, createdAt: -1 });

diseaseDetectionSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    farmerId: this.farmerId.toString(),
    imageUrl: `/api/disease-detection/${this._id.toString()}/image`,
    cropName: this.cropName,
    diseaseName: this.diseaseName || "",
    isHealthy: Boolean(this.isHealthy),
    symptoms: Array.isArray(this.symptoms) ? this.symptoms : [],
    severity: this.severity,
    confidence: this.confidence,
    treatment: Array.isArray(this.treatment) ? this.treatment : [],
    prevention: Array.isArray(this.prevention) ? this.prevention : [],
    expertAdvice: this.expertAdvice || "",
    needsMoreImages: Boolean(this.needsMoreImages),
    moreImagesReason: this.moreImagesReason || "",
    language: this.language,
    createdAt: this.createdAt,
  };
};

const DiseaseDetection = mongoose.model(
  "DiseaseDetection",
  diseaseDetectionSchema
);

export default DiseaseDetection;
