import test from "node:test";
import assert from "node:assert/strict";
import { createHymnInsertionPlan, createHymnRenumberPlan } from "../src/utils/hymnNumbering.js";

const updatedAt = new Date("2026-01-01T00:00:00Z");

function applyOperations(hymns, operations) {
  for (const { updateOne } of operations) {
    const hymn = hymns.find((item) => item._id === updateOne.filter._id);
    assert.ok(hymn);
    assert.equal(hymn.songNumber, updateOne.filter.songNumber);
    const songNumber = updateOne.update.$set.songNumber;
    assert.equal(hymns.some((item) => item !== hymn && item.songNumber === songNumber), false);
    hymn.songNumber = songNumber;
  }
}

test("compacts active hymns first and moves archived hymns after them without unique-index collisions", () => {
  const hymns = [
    { _id: "active-2", songNumber: 2, isArchived: false },
    { _id: "archived-1", songNumber: 1, isArchived: true },
    { _id: "active-4", songNumber: 4, isArchived: false },
    { _id: "archived-3", songNumber: 3, isArchived: true },
  ];
  const plan = createHymnRenumberPlan(hymns, "admin-1", updatedAt);

  applyOperations(hymns, plan.stagingOperations);
  applyOperations(hymns, plan.activeOperations);
  applyOperations(hymns, plan.archivedOperations);

  assert.equal(plan.renumberedCount, 4);
  assert.deepEqual(
    hymns.sort((left, right) => left.songNumber - right.songNumber).map(({ _id, songNumber }) => [_id, songNumber]),
    [["active-2", 1], ["active-4", 2], ["archived-1", 3], ["archived-3", 4]],
  );
});

test("repairs an archived first hymn so the active hymn becomes number one", () => {
  const hymns = [
    { _id: "archived-1", songNumber: 1, isArchived: true },
    { _id: "active-2", songNumber: 2, isArchived: false },
  ];
  const plan = createHymnRenumberPlan(hymns, "admin-1", updatedAt);

  applyOperations(hymns, plan.stagingOperations);
  applyOperations(hymns, plan.activeOperations);
  applyOperations(hymns, plan.archivedOperations);

  assert.equal(hymns.find((hymn) => hymn._id === "active-2").songNumber, 1);
  assert.equal(hymns.find((hymn) => hymn._id === "archived-1").songNumber, 2);
});

test("does not update hymns already numbered active-first and archived-last", () => {
  const plan = createHymnRenumberPlan([
    { _id: "active-1", songNumber: 1, isArchived: false },
    { _id: "active-2", songNumber: 2, isArchived: false },
    { _id: "archived-3", songNumber: 3, isArchived: true },
  ], "admin-1", updatedAt);

  assert.deepEqual(plan, {
    stagingOperations: [],
    activeOperations: [],
    archivedOperations: [],
    rollbackEntries: [],
    renumberedCount: 0,
  });
});

test("inserting an active hymn shifts later active and archived hymns", () => {
  const hymns = [
    { _id: "active-1", songNumber: 1, isArchived: false },
    { _id: "active-2", songNumber: 2, isArchived: false },
    { _id: "archived-3", songNumber: 3, isArchived: true },
  ];
  const plan = createHymnInsertionPlan(hymns, "new-hymn", 1, "admin-1", updatedAt);

  applyOperations(hymns, plan.stagingOperations);
  hymns.push({ _id: "new-hymn", songNumber: plan.insertedNumber, isArchived: false });
  applyOperations(hymns, plan.activeOperations);

  assert.deepEqual(
    hymns.sort((left, right) => left.songNumber - right.songNumber).map(({ _id, songNumber }) => [_id, songNumber]),
    [["new-hymn", 1], ["active-1", 2], ["active-2", 3], ["archived-3", 4]],
  );
  assert.equal(plan.rollbackEntries.length, 3);
});

test("insertion positions cannot skip beyond the active catalog", () => {
  assert.throws(
    () => createHymnInsertionPlan([{ _id: "active-1", songNumber: 1, isArchived: false }], "new-hymn", 3, "admin-1", updatedAt),
    /between 1 and 2/,
  );
});
