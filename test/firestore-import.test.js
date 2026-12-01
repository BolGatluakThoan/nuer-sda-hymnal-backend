import test from "node:test";
import assert from "node:assert/strict";
import { decodeFirestore } from "../src/utils/firestoreImport.js";

test("Firestore import preserves ordinary JSON arrays", () => {
  assert.deepEqual(decodeFirestore({
    tags: ["praise", "worship"],
    sections: [{ id: "verse-1", content: { plainText: "Ɛ̈ bɛ̈n" } }],
  }), {
    tags: ["praise", "worship"],
    sections: [{ id: "verse-1", content: { plainText: "Ɛ̈ bɛ̈n" } }],
  });
});

test("Firestore import decodes typed array and map values", () => {
  assert.deepEqual(decodeFirestore({
    arrayValue: { values: [{ stringValue: "praise" }, { integerValue: "4" }] },
  }), ["praise", 4]);
  assert.deepEqual(decodeFirestore({
    mapValue: { fields: { title: { stringValue: "Hymn" }, active: { booleanValue: true } } },
  }), { title: "Hymn", active: true });
});
