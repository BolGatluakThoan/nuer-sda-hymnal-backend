import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import AdminUser from "../models/AdminUser.js";
import { asyncRoute } from "../middleware/errors.js";
import { validateBody } from "../middleware/validate.js";
import { optionalAdmin, sessionCookie } from "../middleware/auth.js";

const router = Router();
const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

const publicAdmin = (user) => ({
  id: user._id.toString(),
  email: user.email,
  displayName: user.displayName,
  role: user.role,
  isActive: user.isActive,
  lastLoginAt: user.lastLoginAt,
});

router.post("/login", validateBody(loginSchema), asyncRoute(async (req, res) => {
  const user = await AdminUser.findOne({ email: req.body.email.toLowerCase(), isActive: true }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid email or password." });
  }
  user.lastLoginAt = new Date();
  await user.save();
  const token = jwt.sign({ sub: user._id.toString() }, process.env.SESSION_SECRET, { expiresIn: "7d" });
  res.cookie(sessionCookie.name, token, sessionCookie.options);
  return res.json({ user: publicAdmin(user), token });
}));

router.post("/logout", (req, res) => {
  res.clearCookie(sessionCookie.name, { ...sessionCookie.options, maxAge: undefined });
  res.status(204).end();
});

router.get("/me", optionalAdmin, (req, res) => res.json({ user: req.admin ? publicAdmin(req.admin) : null }));

export { publicAdmin };
export default router;
