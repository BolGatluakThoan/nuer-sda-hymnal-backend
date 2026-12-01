import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import AdminUser from "../models/AdminUser.js";

if (!process.env.MONGODB_URI || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
  throw new Error("Set MONGODB_URI, ADMIN_EMAIL and ADMIN_PASSWORD before bootstrapping the first admin.");
}
if (process.env.ADMIN_PASSWORD.length < 6) {
  throw new Error("ADMIN_PASSWORD must be at least 6 characters.");
}

await mongoose.connect(process.env.MONGODB_URI);
try {
  const email = process.env.ADMIN_EMAIL.toLowerCase().trim();
  const existing = await AdminUser.findOne({ email });
  if (existing) throw new Error("An admin with ADMIN_EMAIL already exists; use the admin console to manage it.");
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  await AdminUser.create({
    email,
    displayName: process.env.ADMIN_DISPLAY_NAME || "System Administrator",
    role: "super_admin",
    passwordHash,
    isActive: true,
  });
  console.log(`Created initial super-admin account for ${email}.`);
} finally {
  await mongoose.disconnect();
}
