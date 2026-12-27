import { Router } from "express";
import { ObjectId } from "mongodb";
import { verifyIdentity, loadUser, requireRole } from "../middleware/auth.js";
import { validQuantity, toPaisa, orderTotalPaisa } from "../utils/harvest.js";
import { fail, objectId, record, text } from "../utils/http.js";

const router = Router();
router.use(verifyIdentity, loadUser);

// Create an unpaid order. Price, delivery cost and buyer identity are taken
// from MongoDB, not from values that a browser could change.
router.post("/", requireRole("buyer"), async (req, res) => {
  const db = req.app.locals.db;
  const batch = await db.collection("batches").findOne({ _id: objectId(req.body.batchId) });
  if (!batch) fail(404, "Harvest batch not found.");
  const quantity = req.body.quantity;
  if (!validQuantity(batch, quantity)) fail(409, "This quantity is not available for pre-order.");

  const id = new ObjectId();
  const order = {
    _id: id,
    buyerId: req.user._id,
    buyerName: req.user.name,
    buyerEmail: req.user.email,
    batchId: batch._id,
    harvestTitle: batch.title,
    quantity,
    pricePerKg: batch.pricePerKg,
    deliveryCharge: batch.deliveryCharge,
    totalPaisa: orderTotalPaisa(quantity, toPaisa(batch.pricePerKg), toPaisa(batch.deliveryCharge)),
    currency: "BDT",
    paymentEnvironment: "sandbox",
    district: text(req.body.district, "Delivery district"),
    address: text(req.body.address, "Delivery address", 500),
    phone: text(req.body.phone, "Phone", 30),
    status: "Awaiting payment",
    paymentStatus: "Not paid",
    // Each order has one unique gateway transaction reference (24 characters).
    transactionId: id.toString(),
    createdAt: new Date(),
  };
  await db.collection("orders").insertOne(order);
  // Stock is not reserved yet; payment validation performs the actual stock update.
  res.status(201).json(record(order));
});

router.get("/mine", requireRole("buyer"), async (req, res) => {
  const orders = await req.app.locals.db.collection("orders").find({ buyerId: req.user._id }).sort({ createdAt: -1 }).toArray();
  res.json(orders.map(record));
});

router.get("/all", requireRole("admin"), async (req, res) => {
  const orders = await req.app.locals.db.collection("orders").find().sort({ createdAt: -1 }).limit(200).toArray();
  res.json(orders.map(record));
});

router.get("/:id", requireRole("buyer", "admin"), async (req, res) => {
  const filter = { _id: objectId(req.params.id) };
  if (req.user.role === "buyer") filter.buyerId = req.user._id;
  const order = await req.app.locals.db.collection("orders").findOne(filter);
  if (!order) fail(404, "Order not found.");
  res.json(record(order));
});

export default router;
