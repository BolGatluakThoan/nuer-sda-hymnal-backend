function createUpdateOperation(hymn, currentNumber, songNumber, updatedBy, updatedAt) {
  return {
    updateOne: {
      filter: { _id: hymn._id, songNumber: currentNumber },
      update: { $set: { songNumber, "metadata.updatedBy": updatedBy, "metadata.updatedAt": updatedAt } },
    },
  };
}

export function createHymnRenumberPlan(hymns, updatedBy, updatedAt) {
  const sorted = [...hymns].sort((left, right) => left.songNumber - right.songNumber);
  const active = sorted.filter((hymn) => !hymn.isArchived);
  const archived = sorted.filter((hymn) => hymn.isArchived);
  const renumberedCount = active.filter((hymn, index) => hymn.songNumber !== index + 1).length
    + archived.filter((hymn, index) => hymn.songNumber !== active.length + index + 1).length;
  const maximumNumber = sorted.length ? sorted[sorted.length - 1].songNumber : 0;
  const temporaryBase = Math.max(maximumNumber, sorted.length) + sorted.length;
  let temporaryOffset = 0;

  const stagingOperations = [];
  const archivedOperations = [];
  const rollbackEntries = [];

  archived.forEach((hymn, index) => {
    const songNumber = active.length + index + 1;
    if (hymn.songNumber === songNumber) return;

    const temporaryNumber = temporaryBase + ++temporaryOffset;
    rollbackEntries.push({ _id: hymn._id, songNumber: hymn.songNumber });
    stagingOperations.push({
      updateOne: {
        filter: { _id: hymn._id, songNumber: hymn.songNumber },
        update: { $set: { songNumber: temporaryNumber } },
      },
    });
    archivedOperations.push(createUpdateOperation(hymn, temporaryNumber, songNumber, updatedBy, updatedAt));
  });

  const activeOperations = active.flatMap((hymn, index) => {
    const songNumber = index + 1;
    if (hymn.songNumber === songNumber) return [];
    rollbackEntries.push({ _id: hymn._id, songNumber: hymn.songNumber });
    return [createUpdateOperation(hymn, hymn.songNumber, songNumber, updatedBy, updatedAt)];
  });

  return { stagingOperations, activeOperations, archivedOperations, rollbackEntries, renumberedCount: rollbackEntries.length };
}
