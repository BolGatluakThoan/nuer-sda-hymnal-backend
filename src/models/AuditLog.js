import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    adminId: { type: String, required: true },
    adminEmail: { type: String, required: true },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String, required: true },
    legacyId: { type: String, unique: true, sparse: true },
    description: { type: String, required: true, maxlength: 1000 },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: "" },
  },
  { timestamps: { createdAt: "timestamp", updatedAt: false }, versionKey: false },
);

export default mongoose.model("AuditLog", auditLogSchema);
