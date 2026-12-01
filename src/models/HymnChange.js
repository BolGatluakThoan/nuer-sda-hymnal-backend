import mongoose from "mongoose";

const hymnChangeSchema = new mongoose.Schema(
  {
    hymnId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    committed: { type: Boolean, default: false, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

hymnChangeSchema.index({ committed: 1, _id: 1 });
hymnChangeSchema.index({ committed: 1, createdAt: 1 });

export default mongoose.model("HymnChange", hymnChangeSchema);
