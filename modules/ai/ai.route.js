import { Router } from "express";
import { verifyIdentity, loadUser, requireRole } from "../../middleware/auth.js";
import { askHarvestAssistant } from "./ai.controller.js";

const router = Router();
router.post("/harvest-assistant", verifyIdentity, loadUser, requireRole("buyer"), askHarvestAssistant);
export default router;
