import { Router } from "express";
import { verifyIdentity, loadUser, requireRole } from "../../middleware/auth.js";
import {
  listActiveCrops, listAllCrops, createCrop, updateCrop, deleteCrop
} from "./crops.controller.js";

const router = Router();
router.get("/", listActiveCrops);
router.use(verifyIdentity, loadUser, requireRole("admin"));
router.get("/all", listAllCrops);
router.post("/", createCrop);
router.patch("/:id", updateCrop);
router.delete("/:id", deleteCrop);
export default router;
