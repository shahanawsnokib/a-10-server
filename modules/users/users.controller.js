import { fail, objectId, record, text } from "../../utils/http.js";
import { changeAccountAvailability, setOperatorVerification } from "./user.service.js";

// A signed-in Firebase user creates a KrishiHaat profile once.
// Admin privileges cannot be requested during public registration.
export async function createProfile(req, res) {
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
}


export function getProfile(req, res) { res.json(record(req.user)); }

// Permit basic profile changes only. Never accept role or verification from this form.
export async function updateProfile(req, res) {
  const users = req.app.locals.db.collection("users");
  const fields = { name: text(req.body.name, "Name"), district: text(req.body.district, "District") };
  await users.updateOne({ _id: req.user._id }, { $set: fields });
  res.json(record({ ...req.user, ...fields }));
}

export async function listUsers(req, res) {
  const users = await req.app.locals.db.collection("users").find().sort({ createdAt: -1 }).limit(200).toArray();
  res.json(users.map(record));
}

export async function verifyOperator(req, res) {
  const user = await setOperatorVerification(req.app.locals.db.collection("users"), objectId(req.params.id), req.body.verified);
  res.json(record(user));
}

export async function setAccountDisabled(req, res) {
  const user = await changeAccountAvailability(req.app.locals.db.collection("users"), objectId(req.params.id), req.body.disabled);
  res.json(record(user));
}
