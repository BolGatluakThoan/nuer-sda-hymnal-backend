import jwt from "jsonwebtoken";
import AdminUser from "../models/AdminUser.js";

const cookieName = "nuer_admin_session";

async function resolveAdmin(token) {
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, process.env.SESSION_SECRET);
  } catch (error) {
    if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") return null;
    throw error;
  }
  const user = await AdminUser.findById(payload.sub).select("email displayName role isActive");
  return user?.isActive ? user : null;
}

export function getSessionToken(req, cookieNameOverride = cookieName) {
  const authorization = req.headers?.authorization || "";
  if (typeof authorization === "string" && authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim();
  }
  return req.cookies?.[cookieNameOverride];
}

export async function requireAdmin(req, res, next) {
  const token = getSessionToken(req);
  if (!token) return res.status(401).json({ error: "Authentication required." });
  try {
    const user = await resolveAdmin(token);
    if (!user) return res.status(401).json({ error: "Session is no longer valid." });
    req.admin = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function optionalAdmin(req, res, next) {
  try {
    req.admin = await resolveAdmin(getSessionToken(req));
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin || !roles.includes(req.admin.role)) {
      return res.status(403).json({ error: "You do not have permission to perform this action." });
    }
    return next();
  };
}

export const sessionCookie = {
  name: cookieName,
  options: {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
};
