import mongoose from "mongoose";

const sectionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    type: { type: String, required: true, trim: true },
    number: { type: Number, required: true, min: 0 },
    order: { type: Number, required: true, min: 0 },
    content: {
      plainText: { type: String, default: "" },
      html: { type: String, default: "" },
    },
  },
  { _id: false },
);

const hymnSchema = new mongoose.Schema(
  {
    songNumber: { type: Number, required: true, unique: true, min: 1, index: true },
    title: { type: String, required: true, trim: true, maxlength: 240 },
    subtitle: { type: String, default: "", trim: true, maxlength: 500 },
    composer: { type: String, default: "", trim: true, maxlength: 240 },
    category: { type: String, default: "", trim: true, maxlength: 120 },
    tags: { type: [String], default: [] },
    sections: { type: [sectionSchema], default: [] },
    audio: {
      sourceType: { type: String, default: "url" },
      url: { type: String, default: "" },
    },
    isArchived: { type: Boolean, default: false, index: true },
    metadata: {
      createdAt: { type: Date },
      updatedAt: { type: Date },
      isArchived: { type: Boolean },
      updatedBy: { type: String },
    },
  },
  { timestamps: true, versionKey: false },
);

hymnSchema.index({ title: "text", subtitle: "text", composer: "text", category: "text", tags: "text", "sections.content.plainText": "text" });

export default mongoose.model("Hymn", hymnSchema);
