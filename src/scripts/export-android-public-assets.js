import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const outputDirectory = path.resolve(scriptDir, "../../../client/android/app/src/main/assets/public/offline");
const mediaDirectory = path.join(outputDirectory, "media");
const apiBase = (process.env.PUBLIC_API_URL || process.env.VITE_API_URL || "https://nuer-sda-hymnal-backend.onrender.com/api").replace(/\/$/, "");

async function fetchJson(endpoint) {
  const response = await fetch(`${apiBase}${endpoint}`);
  if (!response.ok) throw new Error(`Failed to fetch ${endpoint}: ${response.status}`);
  return response.json();
}

function extensionFromUrl(url, contentType) {
  const pathname = (() => {
    try { return new URL(url).pathname; }
    catch { return url; }
  })();
  const match = path.extname(pathname).match(/^\.(jpg|jpeg|png|webp|gif)$/i);
  if (match) return match[0].toLowerCase().replace("jpeg", "jpg");
  if (contentType?.includes("png")) return ".png";
  if (contentType?.includes("webp")) return ".webp";
  if (contentType?.includes("gif")) return ".gif";
  return ".jpg";
}

async function downloadAsset(url, name) {
  if (!url || !/^https?:\/\//i.test(url)) return url;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to download ${url}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const extension = extensionFromUrl(url, response.headers.get("content-type"));
  const filename = `${name}${extension}`;
  await fs.writeFile(path.join(mediaDirectory, filename), bytes);
  return `/offline/media/${filename}`;
}

await fs.mkdir(mediaDirectory, { recursive: true });

const [{ config }, { config: keyboardConfig }, { banners }, { announcements }] = await Promise.all([
  fetchJson("/config"),
  fetchJson("/keyboard-config"),
  fetchJson("/banners"),
  fetchJson("/announcements"),
]);

if (config?.welcomePage?.backgroundImageUrl) {
  config.welcomePage.backgroundImageUrl = await downloadAsset(config.welcomePage.backgroundImageUrl, "welcome-background");
}
if (config?.welcomePage?.logoImageUrl) {
  config.welcomePage.logoImageUrl = await downloadAsset(config.welcomePage.logoImageUrl, "welcome-logo");
}

for (let index = 0; index < banners.length; index += 1) {
  if (banners[index].imageUrl) {
    banners[index].imageUrl = await downloadAsset(banners[index].imageUrl, `banner-${index + 1}`);
  }
}

await Promise.all([
  fs.writeFile(path.join(outputDirectory, "config.json"), `${JSON.stringify(config)}\n`, "utf8"),
  fs.writeFile(path.join(outputDirectory, "keyboard-config.json"), `${JSON.stringify(keyboardConfig)}\n`, "utf8"),
  fs.writeFile(path.join(outputDirectory, "banners.json"), `${JSON.stringify(banners)}\n`, "utf8"),
  fs.writeFile(path.join(outputDirectory, "announcements.json"), `${JSON.stringify(announcements)}\n`, "utf8"),
]);

console.info(`Exported Android public assets: ${banners.length} banners, welcome images, config, keyboard settings and announcements.`);