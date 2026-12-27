import { UserModel } from "../modules/users/user.model.js";
import { CropModel } from "../modules/crops/crop.model.js";
import { BatchModel } from "../modules/batches/batch.model.js";
import { OrderModel } from "../modules/orders/order.model.js";
import { PaymentModel } from "../modules/payments/payment.model.js";

export function createModels(connection) {
  return {
    User: UserModel(connection),
    Crop: CropModel(connection),
    Batch: BatchModel(connection),
    Order: OrderModel(connection),
    Payment: PaymentModel(connection),
  };
}
