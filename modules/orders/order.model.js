import { Schema } from "mongoose";

const schema = new Schema({
  batchId: Schema.Types.ObjectId, buyerId: Schema.Types.ObjectId, operatorId: Schema.Types.ObjectId,
  harvestTitle: String, cropName: String, buyerName: String, buyerEmail: String, phone: String, address: String, district: String,
  quantity: Number, pricePerKg: Number, deliveryCharge: Number, totalPaisa: Number, currency: String,
  status: String, paymentStatus: String, transactionId: String, createdAt: Date,
}, { collection: "orders", strict: false, versionKey: false });

export function OrderModel(connection) {
  return connection.model("Order", schema);
}
