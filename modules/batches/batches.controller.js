import { listOpenBatches } from "./batch.service.js";
import { availableKg, batchLabel, canChangeStatus, validHarvestDate, todayInBangladesh, toPaisa } from "../../utils/harvest.js";
import { fail, objectId, record, text, optionalText } from "../../utils/http.js";


function batchResponse(batch) {
  const { operatorEmail, ...publicFields } = batch;
  return { ...record(publicFields), availableKg: availableKg(batch), displayStatus: batchLabel(batch) };
}

// The batch form uses crop master data. Price, quantity and dates are validated
// here even if the frontend already checked them.
async function batchFields(db, body, user, existing) {
  const crop = await db.collection("crops").findOne({ _id: objectId(body.cropId), active: true });
  if (!crop) fail(400, "Choose an active crop.");
  const { totalKg, minimumOrderKg, pricePerKg, deliveryCharge, harvestDate } = body;
  if (!Number.isSafeInteger(totalKg) || totalKg < 1 || totalKg > 1000000 || totalKg < (existing?.bookedKg || 0)) fail(400, "Invalid total quantity; it cannot be below booked kg.");
  if (!Number.isSafeInteger(minimumOrderKg) || minimumOrderKg < 1 || minimumOrderKg > totalKg) fail(400, "Invalid minimum order quantity.");
  if (toPaisa(pricePerKg) === null || pricePerKg <= 0 || toPaisa(deliveryCharge) === null) fail(400, "Invalid price or delivery charge.");
  if (!validHarvestDate(harvestDate) || harvestDate < todayInBangladesh()) fail(400, "Choose a valid upcoming harvest date.");
  return {
    cropId: crop._id,
    crop: crop.name,
    category: crop.category,
    operatorId: user._id,
    operatorEmail: user.email,
    operator: user.farmName || user.group || user.name,
    title: text(body.title, "Title"),
    description: text(body.description, "Description", 3000),
    district: text(body.district, "District"),
    harvestDate, totalKg, minimumOrderKg, pricePerKg, deliveryCharge,
    image: optionalText(body.image, "Image URL", 1000) || crop.image,
  };
}

// Search, sorting and pagination run in MongoDB.
export async function listBatches(req, res) {
  const result = await listOpenBatches(req.app.locals.db.collection("batches"), req.query);
  res.json({ ...result, batches: result.batches.map(batchResponse) });
}

export async function listOwnBatches(req, res) {
  const docs = await req.app.locals.db.collection("batches").find({ operatorId: req.user._id }).sort({ createdAt: -1 }).toArray();
  res.json(docs.map(batchResponse));
}

export async function listAllBatches(req, res) {
  const docs = await req.app.locals.db.collection("batches").find().sort({ createdAt: -1 }).limit(200).toArray();
  res.json(docs.map(batchResponse));
}

export async function getBatch(req, res) {
  const batch = await req.app.locals.db.collection("batches").findOne({ _id: objectId(req.params.id) });
  if (!batch) fail(404, "Harvest batch not found.");
  res.json(batchResponse(batch));
}

export async function createBatch(req, res) {
  const db = req.app.locals.db;
  const fields = await batchFields(db, req.body, req.user);
  const batch = { ...fields, bookedKg: 0, status: "Open", createdAt: new Date() };
  const created = await req.app.locals.models.Batch.create(batch);
  res.status(201).json(batchResponse(created.toObject()));
}

export async function updateBatch(req, res) {
  const db = req.app.locals.db;
  const batches = db.collection("batches");
  const filter = { _id: objectId(req.params.id), operatorId: req.user._id, status: "Open" };
  const existing = await batches.findOne(filter);
  if (!existing) fail(404, "Your open harvest batch was not found.");
  const fields = await batchFields(db, req.body, req.user, existing);
  // Atomic stock guard: a concurrent payment may have booked more kg since reading.
  const updated = await batches.findOneAndUpdate(
    { ...filter, bookedKg: { $lte: fields.totalKg } },
    { $set: { ...fields, updatedAt: new Date() } }, { returnDocument: "after" },
  );
  if (!updated) fail(409, "Batch changed. Refresh and try again.");
  res.json(batchResponse(updated));
}

export async function deleteBatch(req, res) {
  const id = objectId(req.params.id);
  const { db, mongoClient } = req.app.locals;
  await mongoClient.withSession(session => session.withTransaction(async () => {
    const batches = db.collection("batches");
    const batch = await batches.findOne({ _id: id, operatorId: req.user._id }, { session });
    if (!batch) fail(404, "Your harvest batch was not found.");
    if (batch.bookedKg > 0 || await db.collection("orders").findOne({ batchId: id }, { session })) {
      fail(409, "This batch has order history and cannot be deleted.");
    }
    await batches.deleteOne({ _id: id, operatorId: req.user._id }, { session });
  }));
  res.sendStatus(204);
}

export async function listBatchOrders(req, res) {
  const db = req.app.locals.db;
  const filter = { _id: objectId(req.params.id) };
  if (req.user.role === "operator") filter.operatorId = req.user._id;
  const batch = await db.collection("batches").findOne(filter);
  if (!batch) fail(404, "Harvest batch not found.");
  const orders = await db.collection("orders").find({ batchId: batch._id }).sort({ createdAt: -1 }).toArray();
  res.json(orders.map(record));
}

// A transaction makes batch and order changes succeed together or not at all.
// MongoDB Atlas or another replica set is needed for this workflow.
export async function updateBatchStatus(req, res) {
  const { db, mongoClient } = req.app.locals;
  const id = objectId(req.params.id);
  const nextStatus = req.body.status;
  const result = await mongoClient.withSession((session) => session.withTransaction(async () => {
    const batches = db.collection("batches");
    const orders = db.collection("orders");
    const batch = await batches.findOne({ _id: id, operatorId: req.user._id }, { session });
    if (!batch) fail(404, "Your harvest batch was not found.");
    if (!canChangeStatus(batch.status, nextStatus)) fail(409, "This status change is not allowed.");
    await batches.updateOne({ _id: id }, { $set: { status: nextStatus, updatedAt: new Date() } }, { session });

    // Existing unpaid orders cannot be fulfilled after dispatch/cancellation.
    await orders.updateMany({ batchId: id, status: "Awaiting payment" }, { $set: { status: "Cancelled" } }, { session });
    if (nextStatus === "Cancelled") {
      await orders.updateMany({ batchId: id, paymentStatus: "Paid" }, { $set: { status: "Cancelled", paymentStatus: "Refund pending" } }, { session });
    } else {
      await orders.updateMany({ batchId: id, paymentStatus: "Paid" }, { $set: { status: nextStatus } }, { session });
    }
    return { ...batch, status: nextStatus };
  }));
  res.json(batchResponse(result));
}

