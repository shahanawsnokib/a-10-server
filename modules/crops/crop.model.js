import { Schema } from "mongoose";

const schema = new Schema({
  name: { type: String, required: true }, nameKey: String, category: String, image: String, season: String, description: String, active: Boolean, createdAt: Date,
}, { collection: "crops", strict: false, versionKey: false });

export function CropModel(connection) {
  return connection.model("Crop", schema);
}
