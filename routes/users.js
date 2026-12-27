import { Router } from "express";
import { verifyIdentity, loadUser, requireRole } from "../middleware/auth.js";
import { fail, objectId, record, text } from "../utils/http.js";

const router = Router();
router.use(verifyIdentity);

// A signed-in Firebase user creates a KrishiHaat profile once.
// Admin privileges cannot be requested during public registration.
router.post("/", async (req, res) => {
  const users = req.app.locals.db.collection("users");
  const filter = req.identity.userId ? { _id: req.identity.userId } : { firebaseUid: req.identity.uid };
  const existing = await users.findOne(filter);
  if (!existing && req.identity.userId) fail(401, "Account no longer exists.");
  if (existing) return res.json(record(existing));
  const { role, name, district, group } = req.body;
  if (!["buyer", "operator"].includes(role)) fail(400, "Choose buyer or operator.");
  if (!req.identity.email) fail(400, "An email address is required on your Firebase account.");

  const user = {
    firebaseUid: req.identity.uid,
    email: req.identity.email,
    role,
    name: text(name, "Name"),
    district: text(district, "District"),
    group: role === "operator" ? text(group, "Farmer group") : "",
    verified: role === "buyer",
    disabled: false,
    createdAt: new Date(),
  };
  const result = await users.insertOne(user);
  res.status(201).json(record({ ...user, _id: result.insertedId }));
});

router.use(loadUser);

router.get("/me", (req, res) => res.json(record(req.user)));

// Permit basic profile changes only. Never accept role or verification from this form.
router.patch("/me", async (req, res) => {
  const users = req.app.locals.db.collection("users");
  const fields = { name: text(req.body.name, "Name"), district: text(req.body.district, "District") };
  await users.updateOne({ _id: req.user._id }, { $set: fields });
  res.json(record({ ...req.user, ...fields }));
});

router.get("/", requireRole("admin"), async (req, res) => {
  const users = await req.app.locals.db.collection("users").find().sort({ createdAt: -1 }).limit(200).toArray();
  res.json(users.map(record));
});

// Only administrators may verify or revoke a farmer group's approval.
router.patch("/:id/verify", requireRole("admin"), async (req, res) => {
  if (typeof req.body.verified !== "boolean") fail(400, "verified must be true or false.");
  const result = await req.app.locals.db.collection("users").findOneAndUpdate(
    { _id: objectId(req.params.id), role: "operator" },
    { $set: { verified: req.body.verified, isVerified: req.body.verified, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!result) fail(404, "Operator not found.");
  res.json(record(result));
});

router.patch("/:id/disable", requireRole("admin"), async (req, res) => {
  if (typeof req.body.disabled !== "boolean") fail(400, "disabled must be true or false.");
  const result = await req.app.locals.db.collection("users").findOneAndUpdate(
    { _id: objectId(req.params.id), role: { $ne: "admin" } },
    { $set: { disabled: req.body.disabled, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!result) fail(404, "Buyer or operator not found.");
  res.json(record(result));
});

export default router;
