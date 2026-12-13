import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import Hymn from "../models/Hymn.js";
import HymnChange from "../models/HymnChange.js";
import {
  createOfflineHymnBundle,
  createOfflineHymnManifest,
  EMPTY_HYMN_CHANGE_CURSOR,
} from "../utils/offlineHymnBundle.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const outputDirectory = path.resolve(scriptDir, "../../../client/android/app/src/main/assets/public/offline");

async function writeJsonAtomically(filePath, value) {
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(temporaryPath, `${JSON.stringify(value)}\n`, "utf8");
  await fs.rename(temporaryPath, filePath);
}

if (!process.env.MONGODB_URI) throw new Error("Missing required environment variable: MONGODB_URI");

await mongoose.connect(process.env.MONGODB_URI);
try {
  const latestChange = await HymnChange.findOne({ committed: true }).sort({ _id: -1 }).select("_id").lean();
  const cursor = latestChange ? String(latestChange._id) : EMPTY_HYMN_CHANGE_CURSOR;
  const hymns = await Hymn.find({ isArchived: false }).sort({ songNumber: 1 }).lean();
  const bundle = createOfflineHymnBundle({ hymns, cursor, exportedAt: new Date().toISOString() });
  const manifest = createOfflineHymnManifest(bundle);

  await fs.mkdir(outputDirectory, { recursive: true });
  await writeJsonAtomically(path.join(outputDirectory, manifest.file), bundle);
  await writeJsonAtomically(path.join(outputDirectory, `hymns-manifest-v${manifest.formatVersion}.json`), manifest);
  console.info(`Exported ${bundle.hymnCount} published hymns for Android at cursor ${bundle.cursor}.`);
} finally {
  await mongoose.disconnect();
}
