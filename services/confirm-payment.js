import { recordPayment } from "../modules/payments/payment.service.js";
import { fail } from "../utils/errors.js";
import { validQuantity, toPaisa } from "../utils/harvest.js";

// The caller must have validated the transaction directly with SSLCommerz.
// Only this service can turn an unpaid order into a confirmed paid order.
export async function confirmPayment(db, mongoClient, Payment, payment) {
  const transactionId = payment.tran_id;
  if (typeof transactionId !== "string" || !/^[a-f\d]{24}$/i.test(transactionId)) {
    fail(400, "Invalid payment transaction ID.");
  }

  // Use the same session for the payment entry, stock and order. MongoDB
  // commits all three together or rolls them back together.
  return mongoClient.withSession((session) => session.withTransaction(async () => {
    const orders = db.collection("orders");
    const batches = db.collection("batches");
    const order = await orders.findOne({ transactionId }, { session });
    if (!order) fail(404, "Payment transaction not found.");

    const validatedPaisa = toPaisa(Number(payment.amount));
    if (payment.currency !== "BDT" || validatedPaisa !== order.totalPaisa) {
      fail(409, "Validated payment amount or currency did not match the order.");
    }

    await recordPayment(Payment, order, "VALID", payment, session);

    // SSLCommerz may send both a success callback and IPN. If the same payment
    // was processed already, return it without deducting stock a second time.
    if (order.validationId) {
      if (order.validationId !== payment.val_id) {
        fail(409, "Another payment is linked to this order; review manually.");
      }
      return order;
    }

    const fields = {
      validationId: payment.val_id,
      bankTransactionId: String(payment.bank_tran_id || ""),
      paidAt: new Date(),
      updatedAt: new Date(),
    };

    // If the gateway flags a risk, retain the validated record for review.
    // Do not confirm the harvest or deduct stock until the issue is resolved.
    if (String(payment.risk_level) !== "0") {
      fields.paymentStatus = "Review pending";
      await orders.updateOne({ _id: order._id }, { $set: fields }, { session });
      return { ...order, ...fields };
    }

    const batch = await batches.findOne({ _id: order.batchId }, { session });
    // A validated payment may arrive after a failed browser return. A later
    // cancellation or a sold-out harvest leaves the payment pending refund.
    const orderCanBeConfirmed = ["Awaiting payment", "Failed"].includes(order.status);
    const canReserveStock = orderCanBeConfirmed && batch && validQuantity(batch, order.quantity);
    let stockReserved = false;
    if (canReserveStock) {
      // The update only matches if current stock still covers the order.
      const result = await batches.updateOne(
        {
          _id: batch._id,
          status: "Open",
          $expr: { $lte: [{ $add: ["$bookedKg", order.quantity] }, "$totalKg"] },
        },
        { $inc: { bookedKg: order.quantity } }, { session },
      );
      stockReserved = result.modifiedCount === 1;
    }

    fields.status = stockReserved ? "Confirmed" : "Cancelled";
    fields.paymentStatus = stockReserved ? "Paid" : "Refund pending";
    await orders.updateOne({ _id: order._id }, { $set: fields }, { session });
    return { ...order, ...fields };
  }));
}
