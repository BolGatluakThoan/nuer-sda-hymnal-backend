import test from "node:test";
import assert from "node:assert/strict";
import { adminCreateSchema, auditLogDeleteSchema, bannerSchema, hymnSchema } from "../src/schemas.js";
import { withConfigDefaults } from "../src/utils/defaults.js";

test("welcome background configuration remains separate from homepage settings", () => {
  const welcomeBackground = "https://images.example.org/welcome.jpg";
  const config = withConfigDefaults({ welcomePage: { backgroundImageUrl: welcomeBackground } });

  assert.equal(config.welcomePage.backgroundImageUrl, welcomeBackground);
  assert.equal(config.homepage.backgroundImageUrl, "");
});

test("recent hymn count uses configured fallback and accepts admin configuration", () => {
  const defaultConfig = withConfigDefaults();
  const customConfig = withConfigDefaults({ homepage: { recentHymnLimit: 25 } });

  assert.equal(defaultConfig.homepage.recentHymnLimit, 3);
  assert.equal(customConfig.homepage.recentHymnLimit, 25);
});

test("homepage banner background uses configured slideshow fallback", () => {
  const defaultConfig = withConfigDefaults();
  const staticConfig = withConfigDefaults({ homepage: { bannerBackgroundMode: "static" } });

  assert.equal(defaultConfig.homepage.bannerBackgroundMode, "slideshow");
  assert.equal(staticConfig.homepage.bannerBackgroundMode, "static");
});

test("welcome logo URL is optional and can be customized", () => {
  const defaultConfig = withConfigDefaults();
  const customConfig = withConfigDefaults({ welcomePage: { logoImageUrl: "https://images.example.org/logo.png" } });

  assert.match(defaultConfig.welcomePage.logoImageUrl, /^https:\/\/res\.cloudinary\.com\//);
  assert.equal(customConfig.welcomePage.logoImageUrl, "https://images.example.org/logo.png");
});

test("welcome return-to-hymn shortcut is off by default and admin configurable", () => {
  const defaultConfig = withConfigDefaults();
  const customConfig = withConfigDefaults({ welcomePage: { showResumeHymnLink: true } });

  assert.equal(defaultConfig.welcomePage.showResumeHymnLink, false);
  assert.equal(customConfig.welcomePage.showResumeHymnLink, true);
});

test("welcome footer has a default message and accepts admin customization", () => {
  const defaultConfig = withConfigDefaults();
  const customConfig = withConfigDefaults({ welcomePage: { footerText: "Custom footer" } });

  assert.equal(defaultConfig.welcomePage.footerText, "Rialɛ Bol Gatluaak Thɔaan i̲ kä, kɛ nhök kɛnɛ tɛ̈thlɔaac.");
  assert.equal(customConfig.welcomePage.footerText, "Custom footer");
});

test("welcome Bible verse fields default blank and preserve admin content", () => {
  const defaultConfig = withConfigDefaults();
  const customConfig = withConfigDefaults({
    welcomePage: {
      bibleVerseReference: "John 3:16",
      bibleVerseText: "Custom scripture text",
    },
  });

  assert.equal(defaultConfig.welcomePage.bibleVerseReference, "Jɔ̱ɔ̱n 3:16");
  assert.equal(defaultConfig.welcomePage.bibleVerseText, "Kɛ ɣöö nhɔk Kuoth nɛy diaal ɛlɔ̱ŋ cuɛ Gatdɛ min kɛl kärɔa muɔc, kɛ ɣöö ramɔ wä jɛ ŋäth /cɛ bi li̱w bɛ tekɛ tëk mi thiɛl pek.");
  assert.equal(customConfig.welcomePage.bibleVerseReference, "John 3:16");
  assert.equal(customConfig.welcomePage.bibleVerseText, "Custom scripture text");
});

test("about and contact pages have defaults and preserve partial admin edits", () => {
  const config = withConfigDefaults({
    aboutPage: { description: "Our story" },
    contactPage: { email: "hello@example.org" },
  });

  assert.equal(config.aboutPage.title, "Lääri̲ kɛ kui̲ buɔk diin thuɔk Nuäärä nɛmɛ");
  assert.equal(config.aboutPage.description, "Our story");
  assert.equal(config.contactPage.title, "yɔɔt ni̲ nɛy i̲kä mi̲ të ca̲a̲r mi̲ deri̲ ma̲t nɛy.");
  assert.equal(config.contactPage.email, "hello@example.org");
  assert.equal(config.contactPage.phone, "+251941948731");
});

test("public interface translations use configured labels and preserve saved labels", () => {
  const defaultConfig = withConfigDefaults();
  const translatedConfig = withConfigDefaults({ publicText: { "nav.home": "Thɛɛŋ" } });

  assert.ok(Object.keys(defaultConfig.publicText).length > 0);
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
