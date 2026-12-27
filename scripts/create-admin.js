import "dotenv/config";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { connectDatabase } from "../config/db.js";

// An administrator is created by the project owner using a server-only script.
// There is intentionally no public registration endpoint that grants admin roles.
async function createAdmin() {
  const uid = process.env.ADMIN_FIREBASE_UID;
  if (!uid || !process.env.FIREBASE_PROJECT_ID || !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new Error("Configure ADMIN_FIREBASE_UID and Firebase Admin credentials in Server/.env.");
  }
  initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID, credential: applicationDefault() });
  const firebaseUser = await getAuth().getUser(uid);
  if (!firebaseUser.email || firebaseUser.disabled) throw new Error("Choose an enabled Firebase account with an email address.");
  const { db, client } = await connectDatabase();
  try {
    await db.collection("users").updateOne(
      { firebaseUid: firebaseUser.uid },
      { $set: { email: firebaseUser.email, name: firebaseUser.displayName || "Admin", role: "admin", verified: true, disabled: false }, $setOnInsert: { district: "Dhaka", group: "", createdAt: new Date() } },
      { upsert: true },
    );
    console.log("Administrator profile is ready.");
  } finally {
    await client.close();
  }
}

createAdmin().catch((error) => {
  console.error("Admin setup failed. Check environment settings.", error.name || "Error");
  process.exitCode = 1;
});
