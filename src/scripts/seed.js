import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import Hymn from "../models/Hymn.js";
import Setting from "../models/Setting.js";
import Announcement from "../models/Announcement.js";
import Banner from "../models/Banner.js";
import AuditLog from "../models/AuditLog.js";
import { defaultAppConfig, defaultKeyboardConfig } from "../utils/defaults.js";
import { decodeFirestore } from "../utils/firestoreImport.js";
import { announcementSchema, bannerSchema } from "../schemas.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const bundledFile = path.resolve(scriptDir, "../../data/hymns.seed.json");
const inputFile = path.resolve(process.env.FIRESTORE_EXPORT_FILE || process.env.HYMNS_IMPORT_FILE || bundledFile);

function documentId(record, fallback = "") {
  if (record.id) return String(record.id);
  if (record.name) return String(record.name).split("/").filter(Boolean).at(-1) || fallback;
  return fallback;
}

function recordData(record) {
  if (record.fields) return decodeFirestore(record.fields);
  if (record.data) return decodeFirestore(record.data);
  return decodeFirestore(record);
}

function collectionRecords(parsed, name) {
  const collection = parsed.collections?.[name] ?? parsed[name];
  if (Array.isArray(collection)) return collection.map((record, i) => ({ id: documentId(record, String(i)), data: recordData(record) }));
  if (Array.isArray(collection?.documents)) return collection.documents.map((record, i) => ({ id: documentId(record, String(i)), data: recordData(record) }));
  if (collection && typeof collection === "object") {
    if (collection.fields || collection.data || collection.name) return [{ id: documentId(collection, name), data: recordData(collection) }];
    return Object.entries(collection).map(([id, record]) => ({ id: documentId(record, id), data: recordData(record) }));
  }
  if (Array.isArray(parsed.documents)) {
    return parsed.documents
      .filter((record) => record.name?.split("/documents/")[1]?.split("/")[0] === name)
      .map((record, i) => ({ id: documentId(record, String(i)), data: recordData(record) }));
  }
  return [];
}

function normalizeHymn({ id, data }) {
  return {
    ...data,
    songNumber: Number(data.songNumber ?? id),
    isArchived: data.isArchived === true || data.metadata?.isArchived === true,
    metadata: {
      ...(data.metadata || {}),
      updatedBy: data.metadata?.updatedBy ? String(data.metadata.updatedBy) : undefined,
    },
  };
}

function dateValue(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const parsed = JSON.parse(await fs.readFile(inputFile, "utf8"));
const hymnDocs = Array.isArray(parsed)
  ? parsed.map((record, i) => ({ id: documentId(record, String(i)), data: recordData(record) }))
  : collectionRecords(parsed, "hymns");
const hymns = hymnDocs.map(normalizeHymn);
if (!hymns.length) throw new Error("Import contains no hymns; refusing an empty import.");
const invalidHymns = hymns.filter((hymn) => !Number.isInteger(hymn.songNumber) || hymn.songNumber < 1 || typeof hymn.title !== "string");
if (invalidHymns.length) throw new Error(`${invalidHymns.length} hymn record(s) are missing a valid songNumber or title.`);

const configDocs = collectionRecords(parsed, "config");
const configById = new Map(configDocs.map((doc) => [doc.id, doc.data]));
const globalConfig = configById.get("global");
const keyboardConfig = configById.get("keyboard");
const categoryConfig = configById.get("categories");
const bannerConfig = configById.get("banners");
const bannerDocs = collectionRecords(parsed, "banners");
const announcementDocs = collectionRecords(parsed, "announcements");
const auditDocs = collectionRecords(parsed, "audit_log");

if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI must be set before importing data.");
await mongoose.connect(process.env.MONGODB_URI);
try {
  await Hymn.bulkWrite(hymns.map(({ _id, id, ...hymn }) => ({
    updateOne: {
      filter: { songNumber: hymn.songNumber },
      update: { $set: hymn },
      upsert: true,
    },
  })), { ordered: true });

  if (globalConfig) {
    await Setting.findByIdAndUpdate("global", { value: globalConfig }, { upsert: true });
  } else {
    await Setting.findByIdAndUpdate("global", { $setOnInsert: { value: defaultAppConfig } }, { upsert: true });
  }
  if (keyboardConfig) {
    await Setting.findByIdAndUpdate("keyboard", { value: keyboardConfig }, { upsert: true });
  } else {
    await Setting.findByIdAndUpdate("keyboard", { $setOnInsert: { value: defaultKeyboardConfig } }, { upsert: true });
  }
  if (categoryConfig) {
    await Setting.findByIdAndUpdate("categories", { value: categoryConfig }, { upsert: true });
  }

  const bannerList = bannerDocs.length
    ? bannerDocs.map(({ id, data }) => ({ ...data, id: data.id || id }))
    : Array.isArray(bannerConfig?.list) ? bannerConfig.list : [];
  let invalidBannerCount = 0;
  const validBanners = bannerList.flatMap((banner, index) => {
    if (!banner || typeof banner !== "object" || Array.isArray(banner)) {
      invalidBannerCount += 1;
      return [];
    }
    const expiresAt = dateValue(banner.expiresAt);
    const { updatedBy: _updatedBy, ...data } = banner;
    const result = bannerSchema.safeParse({
      ...data,
      id: String(data.id || `banner_${index + 1}`),
      expiresAt: expiresAt?.toISOString() || null,
    });
    if (!result.success) {
      invalidBannerCount += 1;
      return [];
    }
    return [{ ...result.data, expiresAt }];
  });
  if (validBanners.length) {
    await Banner.bulkWrite(validBanners.map((banner) => ({
      updateOne: { filter: { id: banner.id }, update: { $set: banner }, upsert: true },
    })), { ordered: true });
  }

  let invalidAnnouncementCount = 0;
  const validAnnouncements = announcementDocs.flatMap(({ id, data }) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      invalidAnnouncementCount += 1;
      return [];
    }
    const createdAt = dateValue(data.createdAt) || new Date();
    const expiresAt = dateValue(data.expiresAt);
    const { _id, updatedBy: _updatedBy, ...announcement } = data;
    const result = announcementSchema.safeParse({
      ...announcement,
      id: String(announcement.id || id),
      expiresAt: expiresAt?.toISOString() || null,
    });
    if (!result.success) {
      invalidAnnouncementCount += 1;
      return [];
    }
    return [{ ...result.data, createdAt, expiresAt }];
  });
  if (validAnnouncements.length) {
    await Announcement.bulkWrite(validAnnouncements.map((announcement) => ({
      updateOne: { filter: { id: announcement.id }, update: { $set: announcement }, upsert: true },
    })), { ordered: true });
  }

  const validAuditDocs = auditDocs.filter(({ data }) =>
    data && ["action", "resourceType", "resourceId", "description"].every((key) => typeof data[key] === "string" && data[key].length > 0),
  );
  if (validAuditDocs.length) {
    await AuditLog.bulkWrite(validAuditDocs.map(({ id, data }) => {
      const { _id, ...entry } = data;
      return {
        updateOne: {
          filter: { legacyId: id },
          update: { $set: { ...entry, legacyId: id, adminId: String(entry.adminId || "legacy"), adminEmail: String(entry.adminEmail || "unknown"), timestamp: dateValue(entry.timestamp) || new Date() } },
          upsert: true,
        },
      };
    }), { ordered: true });
  }

  const active = hymns.filter((hymn) => !hymn.isArchived).length;
  const archived = hymns.length - active;
  console.log(`Imported ${hymns.length} hymns (${active} active, ${archived} archived), ${validAnnouncements.length} announcements, ${validBanners.length} banners and ${validAuditDocs.length} audit entries from ${inputFile}.`);
  if (invalidAnnouncementCount || invalidBannerCount || validAuditDocs.length !== auditDocs.length) {
    console.warn(`Skipped invalid legacy records: ${invalidAnnouncementCount} announcements, ${invalidBannerCount} banners, ${auditDocs.length - validAuditDocs.length} audit entries.`);
  }
  if (collectionRecords(parsed, "admins").length) {
    console.log("Admin profiles were not activated: Firebase passwords cannot be migrated. Recreate admins with new secure passwords.");
  }
} finally {
  await mongoose.disconnect();
}
