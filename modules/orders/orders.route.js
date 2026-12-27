import { Router } from "express";
import { verifyIdentity, loadUser, requireRole } from "../../middleware/auth.js";
import {
  createOrder, listOwnOrders, listAllOrders, getOrder
} from "./orders.controller.js";

const router = Router();
router.use(verifyIdentity, loadUser);
router.post("/", requireRole("buyer"), createOrder);
router.get("/mine", requireRole("buyer"), listOwnOrders);
router.get("/all", requireRole("admin"), listAllOrders);
router.get("/:id", requireRole("buyer", "admin"), getOrder);
export default router;
