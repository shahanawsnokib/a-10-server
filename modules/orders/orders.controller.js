import { fail, objectId, record } from "../../utils/http.js";
import { createUnpaidOrder } from "./order.service.js";

export async function createOrder(req, res) {
  const order = await createUnpaidOrder(req.app.locals.db, req.user, req.body);
  res.status(201).json(record(order));
}

export async function listOwnOrders(req, res) {
  const orders = await req.app.locals.db.collection("orders").find({ buyerId: req.user._id }).sort({ createdAt: -1 }).toArray();
  res.json(orders.map(record));
}

export async function listAllOrders(req, res) {
  const orders = await req.app.locals.db.collection("orders").find().sort({ createdAt: -1 }).limit(200).toArray();
  res.json(orders.map(record));
}

export async function getOrder(req, res) {
  const filter = { _id: objectId(req.params.id) };
  if (req.user.role === "buyer") filter.buyerId = req.user._id;
  const order = await req.app.locals.db.collection("orders").findOne(filter);
  if (!order) fail(404, "Order not found.");
  res.json(record(order));
}

