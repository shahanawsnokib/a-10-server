import { ObjectId } from "mongodb";
import { fail } from "./errors.js";
export { fail } from "./errors.js";

// Reject invalid URLs such as /batches/abc before querying MongoDB.
export function objectId(value) {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) {
    fail(400, "Invalid record ID.");
  }
  return new ObjectId(value);
}

// MongoDB calls its ID _id. The frontend uses id, so expose a string id as well.
export function record(document) {
  if (!document) return null;
  return { ...document, id: document._id.toString() };
}

export function text(value, label, max = 120) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    fail(400, `${label} is required and must be at most ${max} characters.`);
  }
  return value.trim();
}

export function optionalText(value, label, max = 120) {
  return value === undefined || value === "" ? "" : text(value, label, max);
}
