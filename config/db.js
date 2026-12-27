import { MongoClient } from "mongodb";

// Create a single MongoDB connection for the whole server. The driver manages
// a connection pool, so each request does not need to open a new connection.
export async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new Error("Set MONGODB_URI in Server/.env first.");
  }

  const client = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
  });

  try {
    await client.connect();
    const db = client.db(process.env.DB_NAME || "krishihaat");

    // Indexes enforce uniqueness and speed up common dashboard lookups.
    const users = db.collection("users");
    await users.createIndex({ firebaseUid: 1 }, {
      name: "firebaseUid_unique_when_present",
      unique: true,
      partialFilterExpression: { firebaseUid: { $type: "string" } },
    });
    const legacyIndex = (await users.indexes()).find(index =>
      index.name === "firebaseUid_1" && index.unique && !index.partialFilterExpression,
    );
    if (legacyIndex) await users.dropIndex(legacyIndex.name);
    await db.collection("crops").createIndex({ nameKey: 1 }, { unique: true });
    await db.collection("batches").createIndex({ status: 1, harvestDate: 1 });
    await db.collection("batches").createIndex({ operatorId: 1, status: 1 });
    await db.collection("orders").createIndex({ buyerId: 1, createdAt: -1 });
    await db.collection("orders").createIndex({ batchId: 1, status: 1 });
    await db.collection("orders").createIndex({ transactionId: 1 }, { unique: true });
    return { client, db };
  } catch (error) {
    await client.close();
    throw error;
  }
}
