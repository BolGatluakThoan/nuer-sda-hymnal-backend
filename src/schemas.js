import { z } from "zod";

const sectionSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1).max(40),
  number: z.number().int().min(0),
  order: z.number().int().min(0),
  content: z.object({ plainText: z.string().max(5000), html: z.string().max(20000).default("") }),
});

export const hymnSchema = z.object({
  songNumber: z.number().int().min(1),
  title: z.string().trim().min(1).max(240),
  subtitle: z.string().max(500).default(""),
  composer: z.string().max(240).default(""),
  category: z.string().max(120).default(""),
  tags: z.array(z.string().max(100)).max(50).default([]),
  sections: z.array(sectionSchema).max(20).default([]),
  audio: z.object({ sourceType: z.string().default("url"), url: z.string().max(2048).default("") }).nullable().optional(),
});

export const announcementSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(240),
  body: z.string().trim().min(1).max(5000),
  isActive: z.boolean().default(true),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const bannerSchema = z.object({
  id: z.string().min(1),
  imageUrl: z.string().max(2048).default(""),
  title: z.string().max(240).default(""),
  description: z.string().max(1000).default(""),
  linkType: z.enum(["hymn", "category", "external", "none"]).default("none"),
  linkTarget: z.string().max(2048).default(""),
  displayOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
  expiresAt: z.string().datetime().nullable().optional(),
}).superRefine((banner, context) => {
  if (banner.linkType === "external") {
    try {
      const url = new URL(banner.linkTarget);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error("Unsupported protocol.");
    } catch {
      context.addIssue({ code: "custom", path: ["linkTarget"], message: "External links must use http or https." });
    }
  }
});

export const adminCreateSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(6).max(128),
  displayName: z.string().trim().min(1).max(160),
  role: z.enum(["super_admin", "content_admin", "branding_admin", "media_admin", "moderator"]),
});

export const auditLogDeleteSchema = z.object({
  ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(500),
});
