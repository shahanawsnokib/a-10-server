import { Schema } from "mongoose";

const schema = new Schema({
  cropId: Schema.Types.ObjectId, operatorId: Schema.Types.ObjectId, crop: String, category: String,
  title: { type: String, required: true }, description: String, image: String, district: String, harvestDate: String,
  totalKg: Number, bookedKg: Number, pricePerKg: Number, minimumOrderKg: Number, deliveryCharge: Number,
  status: { type: String, enum: ["Open", "Dispatched", "Delivered", "Cancelled"] }, createdAt: Date,
}, { collection: "batches", strict: false, versionKey: false });

export function BatchModel(connection) {
  return connection.model("Batch", schema);
}
