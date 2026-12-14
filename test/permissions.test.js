import test from "node:test";
import assert from "node:assert/strict";
import { getSessionToken, optionalAdmin, requireAdmin, requireRole } from "../src/middleware/auth.js";

function responseStub() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("optionalAdmin returns an anonymous session without an authorization error", async () => {
  let continued = false;
  const req = { cookies: {} };

  await optionalAdmin(req, responseStub(), () => { continued = true; });

  assert.equal(continued, true);
  assert.equal(req.admin, null);
});

test("requireAdmin still rejects an absent session", async () => {
  let continued = false;
  const res = responseStub();

  await requireAdmin({ cookies: {} }, res, () => { continued = true; });

  assert.equal(continued, false);
  assert.equal(res.statusCode, 401);
});

test("getSessionToken accepts an Authorization bearer token when cookies are unavailable", () => {
  const req = {
    cookies: {},
    headers: { authorization: "Bearer android-session-token" },
  };

  assert.equal(getSessionToken(req), "android-session-token");
});

test("requireRole allows only a matching active request role", () => {
  let continued = false;
  const res = responseStub();
  requireRole("super_admin", "content_admin")({ admin: { role: "content_admin" } }, res, () => { continued = true; });
  assert.equal(continued, true);
  assert.equal(res.statusCode, 200);
});

test("requireRole rejects roles not granted access", () => {
  let continued = false;
  const res = responseStub();
  requireRole("super_admin")({ admin: { role: "moderator" } }, res, () => { continued = true; });
  assert.equal(continued, false);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.error, /permission/);
});
