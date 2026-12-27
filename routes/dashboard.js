import { Router } from "express";
import { verifyIdentity, loadUser } from "../middleware/auth.js";

const router = Router();
router.use(verifyIdentity, loadUser);

// MongoDB aggregation builds dashboard metrics from the real stored records.
// Start with a role-specific filter so buyers and operators only see their data.
router.get("/", async (req, res) => {
  const db = req.app.locals.db;
  const orders = db.collection("orders");
  const batches = db.collection("batches");
  const batchFilter = req.user.role === "operator" ? { operatorId: req.user._id } : {};
  let orderFilter = {};
  if (req.user.role === "buyer") orderFilter = { buyerId: req.user._id };
  if (req.user.role === "operator") {
    const batchIds = await batches.distinct("_id", batchFilter);
    orderFilter = { batchId: { $in: batchIds } };
  }

  // $match filters documents, and $group counts/sums them by their status.
  const orderStatuses = await orders.aggregate([
    { $match: orderFilter },
    { $group: { _id: "$status", count: { $sum: 1 }, quantity: { $sum: "$quantity" } } },
    { $sort: { _id: 1 } },
  ]).toArray();

  const paymentStatuses = await orders.aggregate([
    { $match: orderFilter },
    { $group: { _id: "$paymentStatus", count: { $sum: 1 }, totalPaisa: { $sum: "$totalPaisa" } } },
    { $sort: { _id: 1 } },
  ]).toArray();

  const result = { role: req.user.role, orderStatuses, paymentStatuses, paymentEnvironment: "sandbox" };
  if (req.user.role !== "buyer") {
    result.batchStatuses = await batches.aggregate([
      { $match: batchFilter },
      { $group: { _id: "$status", count: { $sum: 1 }, totalKg: { $sum: "$totalKg" }, bookedKg: { $sum: "$bookedKg" } } },
    ]).toArray();
  }
  if (req.user.role === "admin") {
    result.userRoles = await db.collection("users").aggregate([
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]).toArray();
    result.pendingOperators = await db.collection("users").countDocuments({ role: "operator", verified: false, disabled: false });
    result.activeCrops = await db.collection("crops").countDocuments({ active: true });
  }
  res.json(result);
});

export default router;
