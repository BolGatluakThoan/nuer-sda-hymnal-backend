import mongoose from "mongoose";

const announcementSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 240 },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    isActive: { type: Boolean, default: true, index: true },
    expiresAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "AdminUser" },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.model("Announcement", announcementSchema);
