import mongoose from "mongoose";

const bannerSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    imageUrl: { type: String, default: "" },
    title: { type: String, default: "", maxlength: 240 },
    description: { type: String, default: "", maxlength: 1000 },
    linkType: { type: String, enum: ["hymn", "category", "external", "none"], default: "none" },
    linkTarget: { type: String, default: "" },
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "AdminUser" },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.model("Banner", bannerSchema);
