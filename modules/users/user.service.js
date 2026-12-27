import { fail } from "../../utils/http.js";

// The route checks the administrator role. Update both verification fields
// because older operator records and screens still use "verified".
export async function setOperatorVerification(users, id, verified) {
  if (typeof verified !== "boolean") fail(400, "verified must be true or false.");
  const result = await users.findOneAndUpdate(
    { _id: id, role: "operator" },
    { $set: { verified: verified, isVerified: verified, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!result) fail(404, "Operator not found.");
  return result;
}

export async function changeAccountAvailability(users, id, disabled) {
  if (typeof disabled !== "boolean") fail(400, "disabled must be true or false.");
  // This screen can disable buyers and operators, including their current sessions.
  const result = await users.findOneAndUpdate(
    { _id: id, role: { $ne: "admin" } },
    { $set: { disabled, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!result) fail(404, "Buyer or operator not found.");
  return result;
}
