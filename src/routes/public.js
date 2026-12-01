import { Router } from "express";
import Hymn from "../models/Hymn.js";
import Announcement from "../models/Announcement.js";
import Banner from "../models/Banner.js";
import Setting from "../models/Setting.js";
import { asyncRoute } from "../middleware/errors.js";
import { defaultAppConfig, defaultKeyboardConfig, withConfigDefaults } from "../utils/defaults.js";

const router = Router();

router.get("/hymns", asyncRoute(async (req, res) => {
  const filter = { isArchived: false };
  if (req.query.category) filter.category = req.query.category;
  const hymns = await Hymn.find(filter).sort({ songNumber: 1 }).lean();
  const query = typeof req.query.q === "string" ? req.query.q.trim().toLocaleLowerCase() : "";
  const results = query
    ? hymns.filter((hymn) => {
      const haystack = [
        hymn.songNumber,
        hymn.title,
        hymn.subtitle,
        hymn.composer,
        hymn.category,
        ...(hymn.tags || []),
        ...(hymn.sections || []).map((section) => section.content?.plainText || ""),
      ].join(" ").normalize("NFC").toLocaleLowerCase();
      return haystack.includes(query.normalize("NFC").toLocaleLowerCase());
    })
    : hymns;
  res.json({ hymns: results });
}));

router.get("/hymns/:songNumber", asyncRoute(async (req, res) => {
  const songNumber = Number(req.params.songNumber);
  if (!Number.isInteger(songNumber) || songNumber < 1) return res.status(400).json({ error: "Invalid hymn number." });
  const hymn = await Hymn.findOne({ songNumber, isArchived: false }).lean();
  if (!hymn) return res.status(404).json({ error: "Hymn not found." });
  res.json({ hymn });
}));

router.get("/config", asyncRoute(async (req, res) => {
  const doc = await Setting.findById("global").lean();
  res.json({ config: withConfigDefaults(doc?.value || defaultAppConfig) });
}));

router.get("/keyboard-config", asyncRoute(async (req, res) => {
  const doc = await Setting.findById("keyboard").lean();
  res.json({ config: doc?.value || defaultKeyboardConfig });
}));

router.get("/categories", asyncRoute(async (req, res) => {
  const doc = await Setting.findById("categories").lean();
  if (doc?.value?.list) return res.json({ categories: doc.value.list });
  const categories = await Hymn.distinct("category", { isArchived: false, category: { $ne: "" } });
  res.json({ categories: categories.sort((a, b) => a.localeCompare(b)) });
}));

router.get("/announcements", asyncRoute(async (req, res) => {
  const now = new Date();
  const announcements = await Announcement.find({
    isActive: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  }).sort({ createdAt: -1 }).lean();
  res.json({ announcements });
}));

router.get("/banners", asyncRoute(async (req, res) => {
  const now = new Date();
  const banners = await Banner.find({
    isActive: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  }).sort({ displayOrder: 1 }).lean();
  res.json({ banners });
}));

export default router;
