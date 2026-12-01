import mongoose from "mongoose";

export const ADMIN_ROLES = ["super_admin", "content_admin", "branding_admin", "media_admin", "moderator"];

const adminUserSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    displayName: { type: String, required: true, trim: true, maxlength: 160 },
    role: { type: String, enum: ADMIN_ROLES, required: true, default: "moderator" },
    isActive: { type: Boolean, default: true },
    passwordHash: { type: String, required: true, select: false },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.model("AdminUser", adminUserSchema);
