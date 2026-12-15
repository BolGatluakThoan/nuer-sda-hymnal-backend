import test from "node:test";
import assert from "node:assert/strict";
import { parseClientOrigins } from "../src/utils/clientOrigins.js";

test("CLIENT_ORIGIN accepts a comma-separated list and trims whitespace", () => {
  assert.deepEqual(
    parseClientOrigins("https://localhost, https://bolgatluakthoan.github.io"),
    ["https://localhost", "https://bolgatluakthoan.github.io"],
  );
});
