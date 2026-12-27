import "dotenv/config";
import { ObjectId } from "mongodb";
import { connectDatabase } from "../config/db.js";
import { createBetterAuth } from "../config/better-auth.js";

const crops = [
  ["Himsagar Mango", "Fruit", "Rajshahi", "May to July", 120],
  ["Bombai Lychee", "Fruit", "Dinajpur", "May to June", 180],
  ["Chinigura Rice", "Rice & Grain", "Dinajpur", "November to February", 135],
  ["Sundarbans Honey", "Honey & Dairy", "Satkhira", "March to May", 700],
  ["River Hilsa", "Fish", "Chandpur", "July to October", 850],
  ["Red Potato", "Vegetable", "Bogura", "January to March", 52],
  ["Green Chili", "Spice", "Jashore", "All year", 90],
  ["Sweet Pumpkin", "Vegetable", "Rangpur", "October to March", 65],
];

async function seedUser(db, auth, email, name, role, password, district, farmName) {
  const users = db.collection("users");
  const existing = await users.findOne({ email });
  if (existing && !existing.seedDemo) throw new Error("A demo email is already used by a regular account.");
  if (!existing) {
    await auth.api.signUpEmail({ body: { email, name, password, phone: "01700000000", district,
      requestedRole: role === "operator" ? "operator" : "user", farmName } });
  }
  return users.findOneAndUpdate({ email }, { $set: {
    role, district, farmName, isVerified: role === "operator", verified: role === "operator", seedDemo: true,
  } }, { returnDocument: "after" });
}

async function seedDemo() {
  const password = process.env.DEMO_USER_PASSWORD;
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
  if (!password || !adminPassword || password === adminPassword) {
    throw new Error("Set different DEMO_USER_PASSWORD and DEMO_ADMIN_PASSWORD values.");
  }
  const { db, client } = await connectDatabase();
  try {
    const auth = createBetterAuth(db, client);
    if (!auth) throw new Error("Better Auth is not configured.");
    await seedUser(db, auth, "admin-demo@krishihaat.example", "Demo Admin", "admin", adminPassword, "Dhaka", "");
    const buyer = await seedUser(db, auth, "buyer-demo@krishihaat.example", "Demo Buyer", "user", password, "Dhaka", "");
    const operators = [
      await seedUser(db, auth, "operator-demo@krishihaat.example", "Rajshahi Demo Cooperative", "operator", password, "Rajshahi", "Rajshahi Demo Cooperative"),
      await seedUser(db, auth, "operator-two@krishihaat.example", "Dinajpur Demo Growers", "operator", password, "Dinajpur", "Dinajpur Demo Growers"),
    ];
    const cropRecords = [];
    for (const [name, category, , season] of crops) {
      const nameKey = name.toLowerCase();
      await db.collection("crops").updateOne({ nameKey }, { $setOnInsert: {
        nameKey, name, category, season, description: "Demonstration crop for KrishiHaat.", image: "", active: true, seedDemo: true, createdAt: new Date(),
      } }, { upsert: true });
      cropRecords.push(await db.collection("crops").findOne({ nameKey }));
    }
    for (let index = 0; index < 12; index++) {
      const cropIndex = index % crops.length;
      const [cropName, category, district, , pricePerKg] = crops[cropIndex];
      const operator = operators[index % operators.length];
      const crop = cropRecords[cropIndex];
      const seedKey = "krishihaat-demo-batch-" + index;
      const status = index === 10 ? "Dispatched" : index === 11 ? "Delivered" : "Open";
      const bookedKg = index === 9 ? 50 : index >= 8 ? 5 : 0;
      const harvestDate = new Date(Date.now() + (index >= 10 ? -index : index + 10) * 86400000).toISOString().slice(0, 10);
      let batch = await db.collection("batches").findOne({ seedKey });
      if (!batch) {
        const fields = { seedKey, seedDemo: true, title: district + " " + cropName + " · Demo harvest",
          description: "Sample harvest for testing KrishiHaat. Checkout runs in the SSLCommerz sandbox.",
          cropId: crop._id, crop: cropName, category, district, harvestDate, image: crop.image || "",
          operatorId: operator._id, operator: operator.farmName, totalKg: 50, bookedKg,
          pricePerKg, minimumOrderKg: 1, deliveryCharge: 60, status, createdAt: new Date() };
        const inserted = await db.collection("batches").insertOne(fields);
        batch = { ...fields, _id: inserted.insertedId };
      }
      if (!bookedKg) continue;
      const seedOrder = "krishihaat-demo-order-" + index;
      let order = await db.collection("orders").findOne({ seedKey: seedOrder });
      if (!order) {
        const id = new ObjectId();
        order = { _id: id, seedKey: seedOrder, seedDemo: true, transactionId: id.toString(),
          batchId: batch._id, buyerId: buyer._id, buyerName: buyer.name, buyerEmail: buyer.email,
          operatorId: operator._id, operatorEmail: operator.email, farmName: operator.farmName,
          cropName, harvestTitle: batch.title, harvestDate, image: batch.image,
          quantity: bookedKg, pricePerKg, deliveryCharge: 60, totalPaisa: (bookedKg * pricePerKg + 60) * 100,
          status: status === "Open" ? "Confirmed" : status, paymentStatus: "Paid", currency: "BDT",
          paymentEnvironment: "seeded-demo", phone: "01700000000", address: "Sample delivery address", district: "Dhaka", createdAt: new Date() };
        await db.collection("orders").insertOne(order);
      }
      await db.collection("payments").updateOne({ tranId: order.transactionId, status: "VALID" }, { $setOnInsert: {
        seedDemo: true, orderId: order._id, batchId: batch._id, buyerId: buyer._id, buyerEmail: buyer.email,
        operatorEmail: operator.email, cropName, tranId: order.transactionId, status: "VALID",
        amount: order.totalPaisa / 100, currency: "BDT", cardType: "Seed fixture", createdAt: new Date(),
      } }, { upsert: true });
    }
    console.log("Seeded eight crops, two verified operators, twelve batches and four labeled sample payments.");
  } finally { await client.close(); }
}

seedDemo().catch(error => { console.error("Demo seeding failed:", error.name); process.exitCode = 1; });
