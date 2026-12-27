import { cropFields } from "./crop.service.js";
import { fail, objectId, record } from "../../utils/http.js";




// The catalog and operator form need only active crops.
export async function listActiveCrops(req, res) {
  const crops = await req.app.locals.db.collection("crops").find({ active: true }).sort({ name: 1 }).toArray();
  res.json(crops.map(record));
}

// Every route below this line requires a verified identity and an admin role.

export async function listAllCrops(req, res) {
  const crops = await req.app.locals.db.collection("crops").find().sort({ name: 1 }).toArray();
  res.json(crops.map(record));
}

export async function createCrop(req, res) {
  const crop = { ...cropFields(req.body), active: true, createdAt: new Date() };
  const created = await req.app.locals.models.Crop.create(crop);
  res.status(201).json(record(created.toObject()));
}

export async function updateCrop(req, res) {
  const fields = cropFields(req.body);
  if (req.body.active !== undefined) {
    if (typeof req.body.active !== "boolean") fail(400, "active must be true or false.");
    fields.active = req.body.active;
  }
  const result = await req.app.locals.db.collection("crops").findOneAndUpdate(
    { _id: objectId(req.params.id) }, { $set: fields }, { returnDocument: "after" },
  );
  if (!result) fail(404, "Crop not found.");
  res.json(record(result));
}

// Soft delete keeps historical batches and orders meaningful. Inactive crops
// disappear from the crop picker, but can be reactivated by an administrator.
export async function deleteCrop(req, res) {
  const id = objectId(req.params.id);
  const { db } = req.app.locals;
  if (await db.collection("batches").findOne({ cropId: id })) fail(409, "This crop is used by a batch. Deactivate it instead.");
  const result = await db.collection("crops").deleteOne({ _id: id });
  if (!result.deletedCount) fail(404, "Crop not found.");
  res.sendStatus(204);
}

