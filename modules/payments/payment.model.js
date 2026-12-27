import { Schema } from "mongoose";

const schema = new Schema({
  orderId: Schema.Types.ObjectId, buyerId: Schema.Types.ObjectId, batchId: Schema.Types.ObjectId, tranId: String,
  valId: String, amount: Number, currency: String, status: { type: String, enum: ["VALID", "FAILED", "CANCELLED"] },
  cardType: String, buyerEmail: String, operatorEmail: String, cropName: String, createdAt: Date,
}, { collection: "payments", strict: false, versionKey: false });

export function PaymentModel(connection) {
  return connection.model("Payment", schema);
}
