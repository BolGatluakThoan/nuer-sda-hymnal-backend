import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { deleteManagedCloudinaryImage, getManagedImagePublicId } from "../src/utils/cloudinary.js";

const cloudName = "hymnal-demo";
const env = {
  CLOUDINARY_CLOUD_NAME: cloudName,
  CLOUDINARY_API_KEY: "test-key",
  CLOUDINARY_API_SECRET: "test-secret",
};

test("managed image URLs are limited to this app's image folders and cloud", () => {
  assert.equal(
    getManagedImagePublicId(`https://res.cloudinary.com/${cloudName}/image/upload/v123/nuer_hymnal/banners/summer.jpg`, cloudName),
    "nuer_hymnal/banners/summer",
  );
  assert.equal(
    getManagedImagePublicId(`https://res.cloudinary.com/other/image/upload/v123/nuer_hymnal/banners/summer.jpg`, cloudName),
    null,
  );
  assert.equal(
    getManagedImagePublicId(`https://res.cloudinary.com/${cloudName}/image/upload/v123/nuer_hymnal/audio/song.mp3`, cloudName),
    null,
  );
});

test("Cloudinary image deletion signs and posts the managed public ID", async () => {
  let requestUrl;
  let requestOptions;
  const result = await deleteManagedCloudinaryImage(
    `https://res.cloudinary.com/${cloudName}/image/upload/v123/nuer_hymnal/branding/welcome.png`,
    env,
    async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return { ok: true, json: async () => ({ result: "ok" }) };
    },
  );

  const params = new URLSearchParams(requestOptions.body);
  const signatureBase = `invalidate=true&public_id=nuer_hymnal/branding/welcome&timestamp=${params.get("timestamp")}${env.CLOUDINARY_API_SECRET}`;
  assert.equal(requestUrl, `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`);
  assert.equal(requestOptions.method, "POST");
  assert.equal(params.get("public_id"), "nuer_hymnal/branding/welcome");
  assert.equal(params.get("api_key"), env.CLOUDINARY_API_KEY);
  assert.equal(params.get("signature"), crypto.createHash("sha1").update(signatureBase).digest("hex"));
  assert.deepEqual(result, { deleted: true, reason: "deleted" });
});

test("non-managed image URLs are never sent for Cloudinary deletion", async () => {
  let requested = false;
  const result = await deleteManagedCloudinaryImage("https://images.example.com/banner.jpg", env, async () => {
    requested = true;
  });

  assert.equal(requested, false);
  assert.deepEqual(result, { deleted: false, reason: "not-managed" });
});
