import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createOfflineHymnBundle,
  createOfflineHymnManifest,
  EMPTY_HYMN_CHANGE_CURSOR,
} from "../src/utils/offlineHymnBundle.js";

test("offline hymn bundle includes published lyrics and version metadata", () => {
  const exportedAt = "2026-12-12T12:00:00.000Z";
  const bundle = createOfflineHymnBundle({
    cursor: "aaaaaaaaaaaaaaaaaaaaaaaa",
    exportedAt,
    hymns: [{
      _id: "bbbbbbbbbbbbbbbbbbbbbbbb",
      songNumber: 8,
      title: "Test hymn",
      category: "Praise",
      sections: [{ content: { plainText: "Lyrics", html: "<p>Lyrics</p>" } }],
      audio: { url: "https://example.test/audio.mp3" },
      isArchived: false,
    }],
  });

  assert.equal(bundle.formatVersion, 1);
  assert.equal(bundle.cursor, "aaaaaaaaaaaaaaaaaaaaaaaa");
  assert.equal(bundle.exportedAt, exportedAt);
  assert.equal(bundle.hymnCount, 1);
  assert.equal(bundle.hymns[0].sections[0].content.plainText, "Lyrics");
  assert.equal(bundle.hymns[0].sections[0].content.html, "<p>Lyrics</p>");
  assert.deepEqual(createOfflineHymnManifest(bundle), {
    formatVersion: 1,
    cursor: "aaaaaaaaaaaaaaaaaaaaaaaa",
    exportedAt,
    hymnCount: 1,
    file: "hymns-v1.json",
  });
});

test("offline hymn bundle rejects empty or invalid published data", () => {
  const base = { cursor: EMPTY_HYMN_CHANGE_CURSOR, exportedAt: "2026-12-12T12:00:00.000Z" };
  assert.throws(() => createOfflineHymnBundle({ ...base, hymns: [] }), /collection is empty/);
  assert.throws(() => createOfflineHymnBundle({
    ...base,
    hymns: [{ _id: "bbbbbbbbbbbbbbbbbbbbbbbb", songNumber: 1, title: "Archived", isArchived: true }],
  }), /Archived hymn/);
  assert.throws(() => createOfflineHymnBundle({
    ...base,
    hymns: [
      { _id: "bbbbbbbbbbbbbbbbbbbbbbbb", songNumber: 1, title: "First" },
      { _id: "cccccccccccccccccccccccc", songNumber: 1, title: "Duplicate" },
    ],
  }), /duplicate IDs or song numbers/);
});
