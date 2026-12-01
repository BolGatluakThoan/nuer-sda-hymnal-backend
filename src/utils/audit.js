import AuditLog from "../models/AuditLog.js";

export function writeAudit(req, { action, resourceType, resourceId, description, before = null, after = null }) {
  return AuditLog.create({
    adminId: req.admin._id,
    adminEmail: req.admin.email,
    action,
    resourceType,
    resourceId: String(resourceId),
    description,
    before,
    after,
    ipAddress: req.ip,
  });
}
