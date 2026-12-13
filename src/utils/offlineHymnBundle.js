export const OFFLINE_HYMN_BUNDLE_FORMAT_VERSION = 1;
export const EMPTY_HYMN_CHANGE_CURSOR = "000000000000000000000000";

const isValidCursor = (cursor) => typeof cursor === "string" && /^[a-f\d]{24}$/i.test(cursor);

export function createOfflineHymnBundle({ hymns, cursor, exportedAt }) {
  if (!Array.isArray(hymns) || hymns.length === 0) {
    throw new Error("The published hymn collection is empty; refusing to build an empty offline database.");
  }
  if (!isValidCursor(cursor)) throw new Error("The hymn change cursor is invalid.");
  if (!Number.isFinite(Date.parse(exportedAt))) throw new Error("The offline hymn export timestamp is invalid.");

  const ids = new Set();
  const numbers = new Set();
  const publishedHymns = hymns.map((hymn) => {
    const id = String(hymn?._id || "");
    if (!/^[a-f\d]{24}$/i.test(id)) throw new Error("A published hymn is missing a valid database ID.");
    if (!Number.isInteger(hymn.songNumber) || hymn.songNumber < 1 || typeof hymn.title !== "string" || !hymn.title.trim()) {
      throw new Error(`Published hymn ${id} is missing a valid number or title.`);
    }
    if (hymn.isArchived === true) throw new Error(`Archived hymn ${id} cannot be included in the offline database.`);
    if (ids.has(id) || numbers.has(hymn.songNumber)) throw new Error("Published hymns contain duplicate IDs or song numbers.");
    ids.add(id);
    numbers.add(hymn.songNumber);
    return { ...hymn, _id: id, isArchived: false };
  });

  return {
    formatVersion: OFFLINE_HYMN_BUNDLE_FORMAT_VERSION,
    cursor: cursor.toLowerCase(),
    exportedAt: new Date(exportedAt).toISOString(),
    hymnCount: publishedHymns.length,
    hymns: publishedHymns,
  };
}

export function createOfflineHymnManifest(bundle) {
  return {
    formatVersion: bundle.formatVersion,
    cursor: bundle.cursor,
    exportedAt: bundle.exportedAt,
    hymnCount: bundle.hymnCount,
    file: `hymns-v${bundle.formatVersion}.json`,
  };
}
