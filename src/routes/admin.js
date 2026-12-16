import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";
import AdminUser, { ADMIN_ROLES } from "../models/AdminUser.js";
import Hymn from "../models/Hymn.js";
import Setting from "../models/Setting.js";
import Announcement from "../models/Announcement.js";
import Banner from "../models/Banner.js";
import AuditLog from "../models/AuditLog.js";
import { requireAdmin, requireRole } from "../middleware/auth.js";
import { asyncRoute } from "../middleware/errors.js";
import { validateBody } from "../middleware/validate.js";
import { adminCreateSchema, announcementSchema, auditLogDeleteSchema, bannerSchema, hymnSchema } from "../schemas.js";
import { writeAudit } from "../utils/audit.js";
import { createHymnInsertionPlan, createHymnRenumberPlan } from "../utils/hymnNumbering.js";
import { deleteManagedCloudinaryImage } from "../utils/cloudinary.js";
import { withHymnChangeCommit } from "../utils/hymnSync.js";

const router = Router();
router.use(requireAdmin);
const branding = requireRole("super_admin", "branding_admin");
const content = requireRole("super_admin", "content_admin");
const announcementsRole = requireRole("super_admin", "moderator");
const superAdmin = requireRole("super_admin");

let hymnNumberingQueue = Promise.resolve();

async function cleanupReplacedImage(previousUrl, currentUrl) {
  if (!previousUrl || previousUrl === currentUrl) return null;

  const [configReference, bannerReference] = await Promise.all([
    Setting.exists({
      _id: "global",
      $or: [
        { "value.welcomePage.backgroundImageUrl": previousUrl },
        { "value.welcomePage.logoImageUrl": previousUrl },
      ],
    }),
    Banner.exists({ imageUrl: previousUrl }),
  ]);
  if (configReference || bannerReference) {
    return "The old image was kept because another app record still uses it.";
  }

  try {
    const result = await deleteManagedCloudinaryImage(previousUrl);
    if (result.reason === "not-managed" && previousUrl.includes("res.cloudinary.com")) {
      return "The old Cloudinary image was unlinked, but could not be deleted because it is outside this app's configured Cloudinary account or folders.";
    }
    return null;
  } catch (error) {
    return `The image reference was updated, but Cloudinary cleanup failed: ${error.message}`;
  }
}

async function withHymnNumberingLock(operation) {
  const previous = hymnNumberingQueue;
  let release;
  hymnNumberingQueue = new Promise((resolve) => { release = resolve; });
  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

async function restoreHymnNumbers(plan) {
  const { rollbackEntries } = plan;
  const ids = rollbackEntries.map((entry) => entry._id);
  const current = await Hymn.find({ _id: { $in: ids } }).select("_id songNumber").lean();
  if (current.length !== rollbackEntries.length) {
    throw new Error("The set of hymns changed during renumbering; automatic rollback could not verify every hymn.");
  }
  const highest = await Hymn.findOne().sort({ songNumber: -1 }).select("songNumber").lean();
  const temporaryBase = Math.max(highest?.songNumber || 0, current.length) + current.length;
  const temporaryNumbers = new Map(current.map((hymn, index) => [String(hymn._id), temporaryBase + index + 1]));
  await Hymn.bulkWrite(current.map((hymn) => ({
    updateOne: {
      filter: { _id: hymn._id },
      update: { $set: { songNumber: temporaryNumbers.get(String(hymn._id)) } },
    },
  })), { ordered: true });
  await Hymn.bulkWrite(rollbackEntries.map((entry) => ({
    updateOne: {
      filter: { _id: entry._id, songNumber: temporaryNumbers.get(String(entry._id)) },
      update: { $set: { songNumber: entry.songNumber } },
    },
  })), { ordered: true });
}

async function applyHymnRenumberPlan(plan) {
  try {
    for (const operations of [plan.stagingOperations, plan.activeOperations, plan.archivedOperations]) {
      if (operations.length) await Hymn.bulkWrite(operations, { ordered: true });
    }
  } catch (renumberError) {
    if (plan.rollbackEntries.length) {
      try {
        await restoreHymnNumbers(plan);
      } catch (rollbackError) {
        const error = new Error("Hymn renumbering failed and automatic rollback could not restore the original numbers.");
        error.cause = renumberError;
        error.rollbackError = rollbackError;
        throw error;
      }
    }
    throw renumberError;
  }
}

router.get("/profile", (req, res) => {
  res.json({ user: { id: req.admin._id, email: req.admin.email, displayName: req.admin.displayName, role: req.admin.role } });
});

router.patch("/profile", asyncRoute(async (req, res) => {
  const schema = z.object({
    displayName: z.string().trim().min(1).max(160).optional(),
    email: z.string().email().max(254).optional(),
    currentPassword: z.string().optional(),
    newPassword: z.string().min(6).max(128).optional(),
  });
  const data = schema.parse(req.body);
  const user = await AdminUser.findById(req.admin._id).select("+passwordHash");
  const isChangingEmail = data.email && data.email.toLowerCase() !== user.email;
  if (data.newPassword || isChangingEmail) {
    if (!data.currentPassword || !(await bcrypt.compare(data.currentPassword, user.passwordHash))) {
      return res.status(400).json({ error: "Enter your current password to change email or password." });
    }
  }
  const before = { email: user.email, displayName: user.displayName };
  if (isChangingEmail) user.email = data.email.toLowerCase();
  if (data.newPassword) {
    user.passwordHash = await bcrypt.hash(data.newPassword, 12);
  }
  if (data.displayName) user.displayName = data.displayName;
  await user.save();
  await writeAudit(req, { action: "update", resourceType: "admin", resourceId: user._id, description: `Updated admin profile: ${user.email}`, before, after: { email: user.email, displayName: user.displayName } });
  res.json({ user: { id: user._id, email: user.email, displayName: user.displayName, role: user.role } });
}));

router.get("/hymns", content, asyncRoute(async (req, res) => {
  const hymns = await Hymn.find().sort({ songNumber: 1 }).lean();
  res.json({ hymns });
}));

router.post("/hymns/renumber", content, asyncRoute(async (req, res) => {
  await withHymnNumberingLock(async () => {
    const hymns = await Hymn.find().sort({ songNumber: 1 }).select("_id songNumber isArchived").lean();
    const plan = createHymnRenumberPlan(hymns, req.admin._id, new Date());
    await withHymnChangeCommit(async (stageChanges) => {
      await stageChanges(plan.rollbackEntries.map((entry) => entry._id));
      await applyHymnRenumberPlan(plan);
      await writeAudit(req, {
        action: "renumber",
        resourceType: "hymn",
        resourceId: "catalog",
        description: `Renumbered active and archived hymns; updated ${plan.renumberedCount} hymn numbers`,
        after: { renumberedCount: plan.renumberedCount },
      });
    });
    res.json({ renumberedCount: plan.renumberedCount });
  });
}));

router.post("/hymns/insert", content, validateBody(hymnSchema), asyncRoute(async (req, res) => {
  await withHymnNumberingLock(async () => {
    const data = req.body;
    const hymns = await Hymn.find().sort({ songNumber: 1 }).select("_id songNumber isArchived").lean();
    const activeCount = hymns.filter((hymn) => !hymn.isArchived).length;
    if (data.songNumber > activeCount + 1) {
      return res.status(400).json({ error: `Choose a position from 1 to ${activeCount + 1}.` });
    }
    const hymnId = new mongoose.Types.ObjectId();
    const plan = createHymnInsertionPlan(hymns, hymnId, data.songNumber, req.admin._id, new Date());
    const result = await withHymnChangeCommit(async (stageChanges) => {
      await stageChanges([...plan.rollbackEntries.map((entry) => entry._id), hymnId]);
      try {
        if (plan.stagingOperations.length) {
          await Hymn.bulkWrite(plan.stagingOperations, { ordered: true });
        }
        await Hymn.create({
          ...data,
          _id: hymnId,
          isArchived: false,
          metadata: { updatedBy: req.admin._id },
        });
        if (plan.activeOperations.length) {
          await Hymn.bulkWrite(plan.activeOperations, { ordered: true });
        }
      } catch (insertionError) {
        try {
          await Hymn.deleteOne({ _id: hymnId });
          if (plan.rollbackEntries.length) await restoreHymnNumbers(plan);
        } catch (rollbackError) {
          const error = new Error("Hymn insertion failed and automatic rollback could not restore the original numbers.");
          error.cause = insertionError;
          error.rollbackError = rollbackError;
          throw error;
        }
        throw insertionError;
      }

      const hymn = await Hymn.findById(hymnId).lean();
      await writeAudit(req, {
        action: "create",
        resourceType: "hymn",
        resourceId: hymn.songNumber,
        description: `Added hymn #${hymn.songNumber}: ${hymn.title}`,
        after: hymn,
      });
      return {
        hymn,
        totalHymns: hymns.length + 1,
        activeHymns: activeCount + 1,
      };
    });
    res.status(201).json({
      ...result,
      created: true,
    });
  });
}));

router.post("/hymns", content, validateBody(hymnSchema), asyncRoute(async (req, res) => {
  await withHymnNumberingLock(async () => {
    const data = req.body;
    const result = await withHymnChangeCommit(async (stageChanges) => {
      const before = await Hymn.findOne({ songNumber: data.songNumber }).lean();
      const hymnId = before?._id || new mongoose.Types.ObjectId();
      await stageChanges([hymnId]);
      const hymn = await Hymn.findOneAndUpdate(
        { songNumber: data.songNumber },
        {
          $set: { ...data, isArchived: false, metadata: { updatedBy: req.admin._id } },
          ...(!before ? { $setOnInsert: { _id: hymnId } } : {}),
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      ).lean();
      if (String(hymn._id) !== String(hymnId)) await stageChanges([hymn._id]);
      const hymns = await Hymn.find().sort({ songNumber: 1 }).select("_id songNumber isArchived").lean();
      const plan = createHymnRenumberPlan(hymns, req.admin._id, new Date());
      await stageChanges(
        plan.rollbackEntries
          .map((entry) => entry._id)
          .filter((id) => String(id) !== String(hymn._id)),
      );
      await applyHymnRenumberPlan(plan);
      const normalizedHymn = await Hymn.findById(hymn._id).lean();
      await writeAudit(req, {
        action: before ? "update" : "create",
        resourceType: "hymn",
        resourceId: normalizedHymn.songNumber,
        description: `${before ? "Updated" : "Created"} hymn #${normalizedHymn.songNumber}: ${normalizedHymn.title}`,
        before,
        after: normalizedHymn,
      });
      return { status: before ? 200 : 201, hymn: normalizedHymn };
    });
    res.status(result.status).json({ hymn: result.hymn });
  });
}));

router.delete("/hymns/:songNumber", content, asyncRoute(async (req, res) => {
  await withHymnNumberingLock(async () => {
    const number = Number(req.params.songNumber);
    if (!Number.isInteger(number) || number < 1) return res.status(400).json({ error: "Invalid hymn number." });
    const existing = await Hymn.findOne({ songNumber: number }).select("_id").lean();
    if (!existing) return res.status(404).json({ error: "Hymn not found." });
    const archived = await withHymnChangeCommit(async (stageChanges) => {
      await stageChanges([existing._id]);
      const hymn = await Hymn.findOneAndUpdate({ songNumber: number }, { isArchived: true, "metadata.updatedBy": req.admin._id }, { new: false }).lean();
      if (!hymn) return false;
      const hymns = await Hymn.find().sort({ songNumber: 1 }).select("_id songNumber isArchived").lean();
      const plan = createHymnRenumberPlan(hymns, req.admin._id, new Date());
      await stageChanges(
        plan.rollbackEntries
          .map((entry) => entry._id)
          .filter((id) => String(id) !== String(existing._id)),
      );
      await applyHymnRenumberPlan(plan);
      await writeAudit(req, {
        action: "archive",
        resourceType: "hymn",
        resourceId: number,
        description: `Archived hymn #${number}: ${hymn.title} and renumbered remaining hymns`,
        before: hymn,
        after: { renumberedCount: plan.renumberedCount },
      });
      return true;
    });
    if (!archived) return res.status(404).json({ error: "Hymn not found." });
    res.status(204).end();
  });
}));

router.delete("/hymns/:songNumber/permanent", content, asyncRoute(async (req, res) => {
  await withHymnNumberingLock(async () => {
    const number = Number(req.params.songNumber);
    if (!Number.isInteger(number) || number < 1) return res.status(400).json({ error: "Invalid hymn number." });
    const existing = await Hymn.findOne({ songNumber: number }).select("_id").lean();
    if (!existing) return res.status(404).json({ error: "Hymn not found." });
    const deleted = await withHymnChangeCommit(async (stageChanges) => {
      await stageChanges([existing._id]);
      const hymn = await Hymn.findOneAndDelete({ songNumber: number }).lean();
      if (!hymn) return false;
      const remaining = await Hymn.find().sort({ songNumber: 1 }).select("_id songNumber isArchived").lean();
      const plan = createHymnRenumberPlan(remaining, req.admin._id, new Date());
      await stageChanges(plan.rollbackEntries.map((entry) => entry._id));
      await applyHymnRenumberPlan(plan);
      await writeAudit(req, {
        action: "delete",
        resourceType: "hymn",
        resourceId: number,
        description: `Permanently deleted hymn #${number}: ${hymn.title} and renumbered remaining hymns`,
        before: hymn,
        after: { renumberedCount: plan.renumberedCount },
      });
      return true;
    });
    if (!deleted) return res.status(404).json({ error: "Hymn not found." });
    res.status(204).end();
  });
}));

router.put("/categories", content, asyncRoute(async (req, res) => {
  const list = z.array(z.string().trim().min(1).max(120)).max(200).parse(req.body.categories);
  const unique = [...new Set(list)];
  await Setting.findByIdAndUpdate("categories", { value: { list: unique }, updatedBy: req.admin._id }, { upsert: true, new: true });
  await writeAudit(req, { action: "update", resourceType: "categories", resourceId: "categories", description: "Updated hymn categories", after: unique });
  res.json({ categories: unique });
}));

router.put("/config", branding, asyncRoute(async (req, res) => {
  const value = z.record(z.unknown()).parse(req.body.config);
  const before = await Setting.findById("global").lean();
  await Setting.findByIdAndUpdate("global", { value, updatedBy: req.admin._id }, { upsert: true, new: true });
  const previousImages = new Set([
    before?.value?.welcomePage?.backgroundImageUrl,
    before?.value?.welcomePage?.logoImageUrl,
  ].filter(Boolean));
  const currentImages = new Set([
    value.welcomePage?.backgroundImageUrl,
    value.welcomePage?.logoImageUrl,
  ].filter(Boolean));
  const cleanupWarnings = [];
  for (const imageUrl of previousImages) {
    if (currentImages.has(imageUrl)) continue;
    const warning = await cleanupReplacedImage(imageUrl, "");
    if (warning) cleanupWarnings.push(warning);
  }
  const cleanupWarning = [...new Set(cleanupWarnings)].join(" ");
  await writeAudit(req, { action: "configChange", resourceType: "config", resourceId: "global", description: "Updated global application configuration", before: before?.value ?? null, after: value });
  res.json({ config: value, ...(cleanupWarning ? { cleanupWarning } : {}) });
}));

router.put("/keyboard-config", branding, asyncRoute(async (req, res) => {
  const value = z.record(z.unknown()).parse(req.body.config);
  await Setting.findByIdAndUpdate("keyboard", { value, updatedBy: req.admin._id }, { upsert: true, new: true });
  await writeAudit(req, { action: "configChange", resourceType: "keyboard", resourceId: "keyboard", description: "Updated Nuer keyboard configuration", after: value });
  res.json({ config: value });
}));

router.get("/announcements", announcementsRole, asyncRoute(async (req, res) => {
  const announcements = await Announcement.find().sort({ createdAt: -1 }).lean();
  res.json({ announcements });
}));

router.put("/announcements", announcementsRole, validateBody(announcementSchema), asyncRoute(async (req, res) => {
  const data = req.body;
  const before = await Announcement.findOne({ id: data.id }).lean();
  const announcement = await Announcement.findOneAndUpdate(
    { id: data.id },
    { ...data, expiresAt: data.expiresAt || null, updatedBy: req.admin._id },
    { upsert: true, new: true, runValidators: true },
  ).lean();
  await writeAudit(req, { action: before ? "update" : "create", resourceType: "announcement", resourceId: data.id, description: `${before ? "Updated" : "Created"} announcement: ${data.title}`, before, after: announcement });
  res.json({ announcement });
}));

router.delete("/announcements/:id", announcementsRole, asyncRoute(async (req, res) => {
  const before = await Announcement.findOneAndDelete({ id: req.params.id }).lean();
  if (!before) return res.status(404).json({ error: "Announcement not found." });
  await writeAudit(req, { action: "delete", resourceType: "announcement", resourceId: req.params.id, description: `Deleted announcement: ${before.title}`, before });
  res.status(204).end();
}));

router.get("/banners", branding, asyncRoute(async (req, res) => {
  const banners = await Banner.find().sort({ displayOrder: 1 }).lean();
  res.json({ banners });
}));

router.put("/banners", branding, validateBody(bannerSchema), asyncRoute(async (req, res) => {
  const data = req.body;
  const before = await Banner.findOne({ id: data.id }).lean();
  const banner = await Banner.findOneAndUpdate(
    { id: data.id },
    { ...data, expiresAt: data.expiresAt || null, updatedBy: req.admin._id },
    { upsert: true, new: true, runValidators: true },
  ).lean();
  const cleanupWarning = await cleanupReplacedImage(before?.imageUrl, banner.imageUrl);
  await writeAudit(req, { action: before ? "update" : "create", resourceType: "banner", resourceId: data.id, description: `${before ? "Updated" : "Created"} banner: ${data.title}`, before, after: banner });
  res.json({ banner, ...(cleanupWarning ? { cleanupWarning } : {}) });
}));

router.delete("/banners/:id", branding, asyncRoute(async (req, res) => {
  const before = await Banner.findOneAndDelete({ id: req.params.id }).lean();
  if (!before) return res.status(404).json({ error: "Banner not found." });
  const cleanupWarning = await cleanupReplacedImage(before.imageUrl, "");
  await writeAudit(req, { action: "delete", resourceType: "banner", resourceId: req.params.id, description: `Deleted banner: ${before.title}`, before });
  res.json({ ...(cleanupWarning ? { cleanupWarning } : {}) });
}));

router.post("/media/signature", requireRole("super_admin", "content_admin", "branding_admin", "media_admin"), asyncRoute(async (req, res) => {
  const folder = z.enum(["banners", "audio", "branding"]).parse(req.body.folder);
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
  if (!cloudName || !apiKey || !apiSecret) return res.status(503).json({ error: "Media uploads are not configured. Enter a URL or configure Cloudinary server credentials." });
  const timestamp = Math.floor(Date.now() / 1000);
  const params = `folder=nuer_hymnal/${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(params).digest("hex");
  res.json({ cloudName, apiKey, timestamp, signature, folder: `nuer_hymnal/${folder}` });
}));

router.get("/users", superAdmin, asyncRoute(async (req, res) => {
  const users = await AdminUser.find().select("email displayName role isActive lastLoginAt createdAt").sort({ createdAt: 1 }).lean();
  res.json({ users });
}));

router.post("/users", superAdmin, validateBody(adminCreateSchema), asyncRoute(async (req, res) => {
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await AdminUser.create({ email: req.body.email.toLowerCase(), displayName: req.body.displayName, role: req.body.role, passwordHash });
  await writeAudit(req, { action: "create", resourceType: "admin", resourceId: user._id, description: `Created admin account: ${user.email}` });
  res.status(201).json({ user: { id: user._id, email: user.email, displayName: user.displayName, role: user.role, isActive: user.isActive } });
}));

router.patch("/users/:id", superAdmin, asyncRoute(async (req, res) => {
  const data = z.object({
    role: z.enum(ADMIN_ROLES).optional(),
    isActive: z.boolean().optional(),
    temporaryPassword: z.string().min(6).max(128).optional(),
  }).refine((value) => Object.keys(value).length > 0).parse(req.body);
  if (req.params.id === req.admin.id && data.isActive === false) return res.status(400).json({ error: "You cannot deactivate your own account." });
  if (req.params.id === req.admin.id && data.role) return res.status(400).json({ error: "You cannot change your own role." });
  if (req.params.id === req.admin.id && data.temporaryPassword) return res.status(400).json({ error: "Use My profile to change your own password." });
  const before = await AdminUser.findById(req.params.id).select("email displayName role isActive").lean();
  if (!before) return res.status(404).json({ error: "Admin account not found." });
  if (before.role === "super_admin" && before.isActive &&
      ((data.role && data.role !== "super_admin") || data.isActive === false)) {
    const activeSuperAdmins = await AdminUser.countDocuments({ role: "super_admin", isActive: true });
    if (activeSuperAdmins <= 1) return res.status(400).json({ error: "At least one active super admin account must remain." });
  }
  const beforeUser = await AdminUser.findById(req.params.id).select("+passwordHash email displayName role isActive").lean();
  if (!beforeUser) return res.status(404).json({ error: "Admin account not found." });
  const update = { role: data.role, isActive: data.isActive };
  if (data.temporaryPassword) update.passwordHash = await bcrypt.hash(data.temporaryPassword, 12);
  const user = await AdminUser.findByIdAndUpdate(
    req.params.id,
    { $set: Object.fromEntries(Object.entries(update).filter(([, value]) => value !== undefined)) },
    { new: true, runValidators: true },
  ).select("email displayName role isActive lastLoginAt").lean();
  await writeAudit(req, { action: "update", resourceType: "admin", resourceId: user._id, description: `Updated admin account: ${user.email}`, before, after: user });
  res.json({ user });
}));

router.delete("/users/:id", superAdmin, asyncRoute(async (req, res) => {
  if (req.params.id === req.admin.id) return res.status(400).json({ error: "You cannot delete your own account." });
  const existing = await AdminUser.findById(req.params.id).select("email role isActive").lean();
  if (existing?.role === "super_admin" && existing.isActive) {
    const activeSuperAdmins = await AdminUser.countDocuments({ role: "super_admin", isActive: true });
    if (activeSuperAdmins <= 1) return res.status(400).json({ error: "At least one active super admin account must remain." });
  }
  const user = await AdminUser.findByIdAndDelete(req.params.id).select("email").lean();
  if (!user) return res.status(404).json({ error: "Admin account not found." });
  await writeAudit(req, { action: "delete", resourceType: "admin", resourceId: req.params.id, description: `Deleted admin account: ${user.email}` });
  res.status(204).end();
}));

router.get("/audit-log", superAdmin, asyncRoute(async (req, res) => {
  const logs = await AuditLog.find().sort({ timestamp: -1 }).limit(500).lean();
  res.json({ logs });
}));

router.delete("/audit-log", superAdmin, validateBody(auditLogDeleteSchema), asyncRoute(async (req, res) => {
  const result = await AuditLog.deleteMany({ _id: { $in: req.body.ids } });
  const deletedCount = result.deletedCount || 0;
  if (deletedCount) {
    await writeAudit(req, {
      action: "delete",
      resourceType: "audit-log",
      resourceId: "selected",
      description: `Deleted ${deletedCount} selected audit log entr${deletedCount === 1 ? "y" : "ies"}`,
      after: { deletedCount },
    });
  }
  res.json({ deletedCount });
}));

export default router;
