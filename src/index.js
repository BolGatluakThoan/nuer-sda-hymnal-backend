import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { errorHandler, notFound } from "./middleware/errors.js";
import apiRouter from "./routes/index.js";
import { recoverUncommittedHymnChanges } from "./utils/hymnSync.js";
import { parseClientOrigins } from "./utils/clientOrigins.js";

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const required = ["MONGODB_URI", "SESSION_SECRET", "CLIENT_ORIGIN"];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}
if (process.env.SESSION_SECRET.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
const allowedClientOrigins = new Set([
  ...parseClientOrigins(process.env.CLIENT_ORIGIN),
  "https://localhost",
]);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      mediaSrc: ["'self'", "blob:", "https:"],
      fontSrc: ["'self'", "data:"],
      connectSrc: ["'self'", "https:"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
}));
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedClientOrigins.has(origin));
  },
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/api/admin/auth/login", rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false }));
app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api", apiRouter);
app.use("/api", notFound);
if (process.env.NODE_ENV === "production") {
  const clientDist = path.resolve(serverDir, "../../client/dist");
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      return res.sendFile(path.join(clientDist, "index.html"));
    });
  }
}
app.use(notFound);
app.use(errorHandler);

await mongoose.connect(process.env.MONGODB_URI);
const recoveredChanges = await recoverUncommittedHymnChanges();
if (recoveredChanges.modifiedCount) {
  console.info(`Recovered ${recoveredChanges.modifiedCount} pending hymn synchronization events.`);
}
const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`Hymnal API listening on port ${port}`));
