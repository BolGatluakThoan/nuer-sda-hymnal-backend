import { Router } from "express";
import authRouter from "./auth.js";
import publicRouter from "./public.js";
import adminRouter from "./admin.js";
import syncRouter from "./sync.js";

const router = Router();
router.use("/admin/auth", authRouter);
router.use("/", publicRouter);
router.use("/sync", syncRouter);
router.use("/admin", adminRouter);

export default router;
