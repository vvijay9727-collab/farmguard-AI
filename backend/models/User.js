import mongoose from "mongoose";
import { normalizePhoneE164 } from "../utils/phoneNormalizer.js";

export const ALLOWED_ROLES = ["farmer", "buyer"];
export const ALLOWED_LANGUAGES = ["en", "te", "hi"];
export const ALLOWED_BUYER_TYPES = [
  "individual",
  "retailer",
  "wholesaler",
  "restaurant",
  "business",
];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [100, "Name cannot exceed 100 characters"],
    },
    mobile: {
      type: String,
      required: [true, "Mobile number is required"],
      unique: true,
      trim: true,
      match: [/^\+?[0-9]{10,15}$/, "Please enter a valid mobile number"],
    },
    phoneNormalized: {
      type: String,
      trim: true,
    },
    phonePinHash: {
      type: String,
      default: null,
      select: false,
    },
    phonePinConfigured: {
      type: Boolean,
      default: false,
    },
    phonePinFailedAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    phonePinLockedUntil: {
      type: Date,
      default: null,
      select: false,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
      unique: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email address"],
    },
    passwordHash: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },
    role: {
      type: String,
      required: [true, "Role is required"],
      enum: {
        values: ALLOWED_ROLES,
        message: "Role must be either 'farmer' or 'buyer'",
      },
    },
    preferredLanguage: {
      type: String,
      enum: {
        values: ALLOWED_LANGUAGES,
        message: "Preferred language must be 'en', 'te', or 'hi'",
      },
      default: "en",
    },
    location: {
      type: String,
      required: [true, "Location is required"],
      trim: true,
      minlength: [2, "Location must be at least 2 characters"],
      maxlength: [150, "Location cannot exceed 150 characters"],
    },
    buyerType: {
      type: String,
      enum: {
        values: ALLOWED_BUYER_TYPES,
        message: "Invalid buyer type",
      },
      default: undefined,
    },
    profileDetails: {
      villageOrTown: { type: String, trim: true, maxlength: 120 },
      bio: { type: String, trim: true, maxlength: 300 },
    },
    smsNotifications: {
      type: Boolean,
      default: false,
    },
    lowDataMode: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    mobile: this.mobile,
    email: this.email || null,
    role: this.role,
    preferredLanguage: this.preferredLanguage,
    location: this.location,
    buyerType: this.role === "buyer" ? this.buyerType || "individual" : null,
    profileDetails: this.profileDetails || {},
    smsNotifications: Boolean(this.smsNotifications),
    lowDataMode: Boolean(this.lowDataMode),
    hasPhonePin: Boolean(this.phonePinConfigured),
    phoneNormalized: this.phoneNormalized || normalizePhoneE164(this.mobile) || null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

userSchema.pre("validate", function syncNormalizedPhone(next) {
  if (this.mobile) {
    const normalized = normalizePhoneE164(this.mobile);
    if (normalized) {
      this.phoneNormalized = normalized;
    }
  }
  next();
});

userSchema.index(
  { phoneNormalized: 1 },
  {
    unique: true,
    partialFilterExpression: { phoneNormalized: { $type: "string" } },
  }
);

const User = mongoose.model("User", userSchema);

export default User;
