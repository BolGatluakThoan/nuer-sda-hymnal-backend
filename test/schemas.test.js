import test from "node:test";
import assert from "node:assert/strict";
import { adminCreateSchema, auditLogDeleteSchema, bannerSchema, hymnSchema } from "../src/schemas.js";
import { withConfigDefaults } from "../src/utils/defaults.js";

test("welcome background configuration remains separate from homepage settings", () => {
  const welcomeBackground = "https://images.example.org/welcome.jpg";
  const config = withConfigDefaults({ welcomePage: { backgroundImageUrl: welcomeBackground } });

  assert.equal(config.welcomePage.backgroundImageUrl, welcomeBackground);
  assert.equal(config.homepage.backgroundImageUrl, undefined);
});

test("welcome logo URL is optional and can be customized", () => {
  const defaultConfig = withConfigDefaults();
  const customConfig = withConfigDefaults({ welcomePage: { logoImageUrl: "https://images.example.org/logo.png" } });

  assert.equal(defaultConfig.welcomePage.logoImageUrl, "");
  assert.equal(customConfig.welcomePage.logoImageUrl, "https://images.example.org/logo.png");
});

test("welcome footer has a default message and accepts admin customization", () => {
  const defaultConfig = withConfigDefaults();
  const customConfig = withConfigDefaults({ welcomePage: { footerText: "Custom footer" } });

  assert.equal(defaultConfig.welcomePage.footerText, "Made with love by Bol Gatluak Thoan");
  assert.equal(customConfig.welcomePage.footerText, "Custom footer");
});

test("about and contact pages have defaults and preserve partial admin edits", () => {
  const config = withConfigDefaults({
    aboutPage: { description: "Our story" },
    contactPage: { email: "hello@example.org" },
  });

  assert.equal(config.aboutPage.title, "About the Nuer SDA Hymnal");
  assert.equal(config.aboutPage.description, "Our story");
  assert.equal(config.contactPage.title, "Contact us");
  assert.equal(config.contactPage.email, "hello@example.org");
  assert.equal(config.contactPage.phone, "");
});

test("public interface translations default to empty and preserve saved labels", () => {
  const defaultConfig = withConfigDefaults();
  const translatedConfig = withConfigDefaults({ publicText: { "nav.home": "Thɛɛŋ" } });

  assert.deepEqual(defaultConfig.publicText, {});
  assert.equal(translatedConfig.publicText["nav.home"], "Thɛɛŋ");
});

test("admin passwords accept six characters and reject shorter values", () => {
  const admin = { email: "admin@example.org", displayName: "Admin", role: "super_admin" };
  assert.equal(adminCreateSchema.safeParse({ ...admin, password: "123456" }).success, true);
  assert.equal(adminCreateSchema.safeParse({ ...admin, password: "12345" }).success, false);
});

test("hymn validation preserves Nuer Unicode and typed lyric sections", () => {
  const parsed = hymnSchema.parse({
    songNumber: 12,
    title: "Ɛ̈ bɛ̈n",
    sections: [{ id: "section-1", type: "chorus", number: 1, order: 0, content: { plainText: "Ɣɛ̈n" } }],
  });
  assert.equal(parsed.sections[0].type, "chorus");
  assert.equal(parsed.sections[0].content.plainText, "Ɣɛ̈n");
  assert.equal(parsed.sections[0].content.html, "");
});

test("banner validation rejects executable external link schemes", () => {
  const banner = {
    id: "banner-1",
    linkType: "external",
    linkTarget: "javascript:alert(1)",
  };
  assert.equal(bannerSchema.safeParse(banner).success, false);
  assert.equal(bannerSchema.safeParse({ ...banner, linkTarget: "https://example.org" }).success, true);
});

test("audit-log deletion accepts a bounded list of Mongo IDs", () => {
  const validIds = ["0123456789abcdef01234567", "fedcba9876543210fedcba98"];

  assert.equal(auditLogDeleteSchema.safeParse({ ids: validIds }).success, true);
  assert.equal(auditLogDeleteSchema.safeParse({ ids: [] }).success, false);
  assert.equal(auditLogDeleteSchema.safeParse({ ids: ["not-an-id"] }).success, false);
  assert.equal(auditLogDeleteSchema.safeParse({ ids: Array(501).fill(validIds[0]) }).success, false);
});
