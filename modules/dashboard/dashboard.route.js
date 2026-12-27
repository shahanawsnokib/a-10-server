import { Router } from "express";
import { verifyIdentity, loadUser } from "../../middleware/auth.js";
import { getDashboardStats } from "./dashboard.controller.js";
const router = Router();
router.use(verifyIdentity, loadUser);
router.get("/", getDashboardStats);
export default router;
