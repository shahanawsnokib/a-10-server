import { Router } from "express";
import { verifyIdentity, loadUser, requireRole } from "../middleware/auth.js";
import { categories } from "../utils/harvest.js";
import { fail, objectId, record, text, optionalText } from "../utils/http.js";

const router = Router();

function cropFields(body) {
  const name = text(body.name, "Crop name");
  if (!categories.includes(body.category)) fail(400, "Choose a valid crop category.");
  return {
    name,
    nameKey: name.toLowerCase(), // Unique index prevents differently cased duplicates.
    category: body.category,
    season: text(body.season, "Season"),
    image: optionalText(body.image, "Image URL", 1000),
  };
}

// The catalog and operator form need only active crops.
router.get("/", async (req, res) => {
  const crops = await req.app.locals.db.collection("crops").find({ active: true }).sort({ name: 1 }).toArray();
  res.json(crops.map(record));
});

// Every route below this line requires a verified identity and an admin role.
router.use(verifyIdentity, loadUser, requireRole("admin"));

router.get("/all", async (req, res) => {
  const crops = await req.app.locals.db.collection("crops").find().sort({ name: 1 }).toArray();
  res.json(crops.map(record));
});

router.post("/", async (req, res) => {
  const crop = { ...cropFields(req.body), active: true, createdAt: new Date() };
  const result = await req.app.locals.db.collection("crops").insertOne(crop);
  res.status(201).json(record({ ...crop, _id: result.insertedId }));
});

router.patch("/:id", async (req, res) => {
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
});

// Soft delete keeps historical batches and orders meaningful. Inactive crops
// disappear from the crop picker, but can be reactivated by an administrator.
router.delete("/:id", async (req, res) => {
  const result = await req.app.locals.db.collection("crops").updateOne(
    { _id: objectId(req.params.id) }, { $set: { active: false } },
  );
  if (!result.matchedCount) fail(404, "Crop not found.");
  res.json({ message: "Crop deactivated." });
});

export default router;
