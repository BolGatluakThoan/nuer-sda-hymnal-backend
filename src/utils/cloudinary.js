import crypto from "node:crypto";

export function getManagedImagePublicId(imageUrl, cloudName) {
  if (!imageUrl || !cloudName) return null;

  let url;
  try {
    url = new URL(imageUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") return null;

  const path = url.pathname.split("/").filter(Boolean);
  if (path[0] !== cloudName || path[1] !== "image" || path[2] !== "upload") return null;

  const folderIndex = path.findIndex((part, index) => (
    index >= 3 && part === "nuer_hymnal" && ["banners", "branding"].includes(path[index + 1])
  ));
  if (folderIndex < 0 || folderIndex + 2 >= path.length) return null;

  const publicIdParts = path.slice(folderIndex);
  const finalPart = publicIdParts[publicIdParts.length - 1];
  const extensionIndex = finalPart.lastIndexOf(".");
  if (extensionIndex > 0) publicIdParts[publicIdParts.length - 1] = finalPart.slice(0, extensionIndex);

  return publicIdParts.join("/");
}

export async function deleteManagedCloudinaryImage(imageUrl, env = process.env, fetchImpl = fetch) {
  const publicId = getManagedImagePublicId(imageUrl, env.CLOUDINARY_CLOUD_NAME);
  if (!publicId) return { deleted: false, reason: "not-managed" };

  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = env;
  if (!apiKey || !apiSecret) throw new Error("Cloudinary deletion credentials are not configured.");

  const timestamp = Math.floor(Date.now() / 1000);
  const signatureBase = `invalidate=true&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(signatureBase).digest("hex");
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: apiKey,
    invalidate: "true",
    signature,
  });
  const response = await fetchImpl(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("Cloudinary returned an unreadable image deletion response.", { cause: error });
  }
  if (!response.ok || !["ok", "not found"].includes(result.result)) {
    throw new Error(result.error?.message || "Cloudinary could not delete the old image.");
  }
  return { deleted: result.result === "ok", reason: result.result === "ok" ? "deleted" : "already-missing" };
}
