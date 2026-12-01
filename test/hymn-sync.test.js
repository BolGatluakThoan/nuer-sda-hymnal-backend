import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import HymnChange from "../src/models/HymnChange.js";
import { recoverUncommittedHymnChanges, serializePublicHymnChanges, withHymnChangeCommit } from "../src/utils/hymnSync.js";

test("public sync returns current published hymns and removal tombstones only", () => {
  const hymn = { _id: "hymn-1", songNumber: 5, title: "Published hymn" };
  const changes = serializePublicHymnChanges(
    [{ hymnId: "hymn-1" }, { hymnId: "archived-hymn" }, { hymnId: "deleted-hymn" }],
    [hymn],
  );

  assert.deepEqual(changes, [
    { type: "upsert", hymn },
    { type: "remove", hymnId: "archived-hymn" },
    { type: "remove", hymnId: "deleted-hymn" },
  ]);
});

test("admin hymn change records are committed even when the operation fails", async () => {
  const originalInsertMany = HymnChange.insertMany;
  const originalUpdateMany = HymnChange.updateMany;
  let committedIds;
  HymnChange.insertMany = async (documents) => documents.map((document) => ({
    ...document,
    _id: new mongoose.Types.ObjectId(),
  }));
  HymnChange.updateMany = async (filter) => {
    committedIds = filter._id.$in;
    return { modifiedCount: committedIds.length };
  };

  try {
    await assert.rejects(
      withHymnChangeCommit(async (stage) => {
        await stage(["aaaaaaaaaaaaaaaaaaaaaaaa"]);
        throw new Error("Hymn save failed");
      }),
      /Hymn save failed/,
    );
    assert.equal(committedIds.length, 1);
  } finally {
    HymnChange.insertMany = originalInsertMany;
    HymnChange.updateMany = originalUpdateMany;
  }
});

test("startup recovery commits events left pending by an interrupted server process", async () => {
  const originalUpdateMany = HymnChange.updateMany;
  let recoveredQuery;
  HymnChange.updateMany = async (filter, update) => {
    recoveredQuery = { filter, update };
    return { modifiedCount: 1 };
  };

  try {
    const result = await recoverUncommittedHymnChanges();
    assert.equal(result.modifiedCount, 1);
    assert.deepEqual(recoveredQuery, {
      filter: { committed: false },
      update: { $set: { committed: true } },
    });
  } finally {
    HymnChange.updateMany = originalUpdateMany;
  }
});
