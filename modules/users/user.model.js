import { Schema } from "mongoose";

const schema = new Schema({
  name: String, email: String, role: { type: String, enum: ["user", "buyer", "operator", "admin"] },
  phone: String, district: String, address: String, farmName: String, isVerified: Boolean, verified: Boolean, disabled: Boolean, createdAt: Date,
}, { collection: "users", strict: false, versionKey: false });

export function UserModel(connection) {
  return connection.model("User", schema);
}
