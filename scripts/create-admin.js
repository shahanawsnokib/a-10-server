import "dotenv/config";
import { connectDatabase } from "../config/db.js";

async function promoteAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error("Set ADMIN_EMAIL to the email of an existing Better Auth account.");

  const { db, client } = await connectDatabase();
  try {
    const updated = await db.collection("users").updateOne(
      { email, firebaseUid: { $exists: false }, emailVerified: { $type: "bool" }, disabled: { $ne: true } },
      { $set: { role: "admin", updatedAt: new Date() } },
    );
    if (!updated.matchedCount) throw new Error("No enabled Better Auth account matched ADMIN_EMAIL.");
    console.log("Better Auth administrator role updated.");
  } finally {
    await client.close();
  }
}

promoteAdmin().catch(error => {
  console.error("Admin setup failed. Check ADMIN_EMAIL and MongoDB.", error.name);
  process.exitCode = 1;
});
