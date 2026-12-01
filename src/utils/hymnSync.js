import mongoose from "mongoose";
import HymnChange from "../models/HymnChange.js";

export async function stageHymnChanges(hymnIds) {
  const ids = [...new Set(hymnIds.filter(Boolean).map(String))];
  if (!ids.length) return [];
  return HymnChange.insertMany(ids.map((hymnId) => ({
    hymnId: new mongoose.Types.ObjectId(hymnId),
    committed: false,
  })));
}

export async function commitHymnChanges(changes) {
  const ids = changes.map((change) => change._id);
  if (!ids.length) return;
  await HymnChange.updateMany({ _id: { $in: ids } }, { $set: { committed: true } });
}

export async function recordHymnChanges(hymnIds) {
  const changes = await stageHymnChanges(hymnIds);
  await commitHymnChanges(changes);
}

export async function withHymnChangeCommit(operation) {
  const changes = [];
  let operationFailed = false;
  const stage = async (hymnIds) => {
    const staged = await stageHymnChanges(hymnIds);
    changes.push(...staged);
    return staged;
  };

  try {
    return await operation(stage);
  } catch (error) {
    operationFailed = true;
    throw error;
  } finally {
    try {
      await commitHymnChanges(changes);
    } catch (error) {
      if (!operationFailed) throw error;
      console.error("Could not commit staged hymn synchronization events after a failed admin operation.", error);
    }
  }
}

export async function recoverUncommittedHymnChanges() {
  return HymnChange.updateMany({ committed: false }, { $set: { committed: true } });
}

export function serializePublicHymnChanges(events, hymns) {
  const currentHymns = new Map(hymns.map((hymn) => [String(hymn._id), hymn]));
  return events.map((event) => {
    const hymnId = String(event.hymnId);
    const hymn = currentHymns.get(hymnId);
    return hymn ? { type: "upsert", hymn } : { type: "remove", hymnId };
  });
}
