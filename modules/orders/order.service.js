import { ObjectId } from "mongodb";
import { validQuantity, toPaisa, orderTotalPaisa, withinHarvestWindow } from "../../utils/harvest.js";
import { fail, objectId, text } from "../../utils/http.js";

// Create an unpaid order. Price, delivery cost and buyer identity are taken
// from MongoDB, not from values that a browser could change.
export async function createUnpaidOrder(db, buyer, input) {
  const batch = await db.collection("batches").findOne({ _id: objectId(input.batchId) });
  if (!batch) fail(404, "Harvest batch not found.");
  if (!withinHarvestWindow(batch.harvestDate)) fail(409, "The pre-order window for this harvest has closed.");
  const quantity = input.quantity;
  if (!validQuantity(batch, quantity)) fail(409, "This quantity is not available for pre-order.");

  // Keep an order-time snapshot so later batch edits cannot change the charge.
  // Calculate in paisa to avoid decimal rounding in the payment comparison.
  const pricePaisa = toPaisa(batch.pricePerKg);
  const deliveryPaisa = toPaisa(batch.deliveryCharge);
  const totalPaisa = orderTotalPaisa(quantity, pricePaisa, deliveryPaisa);
  const id = new ObjectId();
  const order = {
    _id: id,
    buyerId: buyer._id,
    buyerName: buyer.name,
    buyerEmail: buyer.email,
    batchId: batch._id,
    harvestTitle: batch.title,
    cropName: batch.crop,
    farmName: batch.operator,
    image: batch.image,
    harvestDate: batch.harvestDate,
    operatorId: batch.operatorId,
    operatorEmail: batch.operatorEmail || "",
    quantity,
    pricePerKg: batch.pricePerKg,
    deliveryCharge: batch.deliveryCharge,
    totalPaisa,
    currency: "BDT",
    paymentEnvironment: "sandbox",
    district: text(input.district, "Delivery district"),
    address: text(input.address, "Delivery address", 500),
    phone: text(input.phone, "Phone", 30),
    status: "Awaiting payment",
    paymentStatus: "Not paid",
    // Each order has one unique gateway transaction reference (24 characters).
    transactionId: id.toString(),
    createdAt: new Date(),
  };
  // Payment validation is the step that reserves stock.
  await db.collection("orders").insertOne(order);
  return order;
}
