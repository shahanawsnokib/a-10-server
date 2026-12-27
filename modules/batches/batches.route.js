import { Router } from "express";
import { verifyIdentity, loadUser, requireRole, requireVerifiedOperator } from "../../middleware/auth.js";
import {
  listBatches, listOwnBatches, listAllBatches, getBatch, createBatch, updateBatch, deleteBatch, listBatchOrders, updateBatchStatus
} from "./batches.controller.js";

const router = Router();
const authenticated = [verifyIdentity, loadUser];
const operatorOnly = [...authenticated, requireVerifiedOperator];
router.get("/", listBatches);
router.get("/mine", ...authenticated, requireRole("operator"), listOwnBatches);
router.get("/all", ...authenticated, requireRole("admin"), listAllBatches);
router.get("/:id", getBatch);
router.post("/", ...operatorOnly, createBatch);
router.patch("/:id", ...operatorOnly, updateBatch);
router.delete("/:id", ...operatorOnly, deleteBatch);
router.get("/:id/orders", ...authenticated, requireRole("operator", "admin"), listBatchOrders);
router.patch("/:id/status", ...operatorOnly, updateBatchStatus);
export default router;
