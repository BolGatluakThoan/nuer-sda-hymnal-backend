import { Router } from "express";
import mongoose from "mongoose";
import Hymn from "../models/Hymn.js";
import HymnChange from "../models/HymnChange.js";
import { asyncRoute } from "../middleware/errors.js";
import { serializePublicHymnChanges } from "../utils/hymnSync.js";

const router = Router();
const emptyCursor = "000000000000000000000000";
const maximumPageSize = 500;

function readCursor(value, name) {
  if (value === undefined || value === "") return new mongoose.Types.ObjectId(emptyCursor);
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) return null;
  return new mongoose.Types.ObjectId(value);
}

function readLimit(value) {
  if (value === undefined) return 100;
  if (typeof value !== "string") return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return Math.min(parsed, maximumPageSize);
}

router.get("/status", asyncRoute(async (req, res) => {
  const latest = await HymnChange.findOne({ committed: true }).sort({ _id: -1 }).select("_id createdAt").lean();
  res.json({
    cursor: latest ? String(latest._id) : emptyCursor,
    changedAt: latest?.createdAt || null,
  });
}));

router.get("/snapshot", asyncRoute(async (req, res) => {
  const after = readCursor(req.query.after, "snapshot");
  if (!after) return res.status(400).json({ error: "Invalid snapshot cursor." });
  const limit = readLimit(req.query.limit);
  if (!limit) return res.status(400).json({ error: "Page size must be a positive integer." });
  const hymns = await Hymn.find({ isArchived: false, _id: { $gt: after } })
    .sort({ _id: 1 })
    .limit(limit + 1)
    .lean();
  const hasMore = hymns.length > limit;
  const page = hasMore ? hymns.slice(0, limit) : hymns;
  res.json({
    hymns: page,
    nextCursor: page.length ? String(page[page.length - 1]._id) : String(after),
    hasMore,
  });
}));

router.get("/changes", asyncRoute(async (req, res) => {
  const after = readCursor(req.query.since, "change");
  if (!after) return res.status(400).json({ error: "Invalid change cursor." });
  const limit = readLimit(req.query.limit);
  if (!limit) return res.status(400).json({ error: "Page size must be a positive integer." });
  const events = await HymnChange.find({ committed: true, _id: { $gt: after } })
    .sort({ _id: 1 })
    .limit(limit + 1)
    .select("_id hymnId")
    .lean();
  const hasMore = events.length > limit;
  const page = hasMore ? events.slice(0, limit) : events;
  const hymnIds = [...new Set(page.map((event) => String(event.hymnId)))];
  const hymns = hymnIds.length
    ? await Hymn.find({ _id: { $in: hymnIds }, isArchived: false }).lean()
    : [];
  const changes = serializePublicHymnChanges(page, hymns);
  res.json({
    changes,
    nextCursor: page.length ? String(page[page.length - 1]._id) : String(after),
    hasMore,
  });
}));

export default router;
