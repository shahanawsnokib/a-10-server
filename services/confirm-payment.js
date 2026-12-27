import { recordPayment } from "../modules/payments/payment.service.js";
import { fail } from "../utils/errors.js";
import { validQuantity, toPaisa } from "../utils/harvest.js";

// The caller must have validated the transaction directly with SSLCommerz.
// Only this service can turn an unpaid order into a confirmed paid order.
export async function confirmPayment(db, mongoClient, Payment, payment) {
  if (typeof payment.tran_id !== "string" || !/^[a-f\d]{24}$/i.test(payment.tran_id)) fail(400, "Invalid payment transaction ID.");
  return mongoClient.withSession((session) => session.withTransaction(async () => {
    const orders = db.collection("orders");
    const batches = db.collection("batches");
    const order = await orders.findOne({ transactionId: payment.tran_id }, { session });
    if (!order) fail(404, "Payment transaction not found.");
    if (payment.currency !== "BDT" || toPaisa(Number(payment.amount)) !== order.totalPaisa) {
      fail(409, "Validated payment amount or currency did not match the order.");
    }

    await recordPayment(Payment, order, "VALID", payment, session);

    // SSLCommerz may send both a success callback and IPN. If the same payment
    // was processed already, return it without deducting stock a second time.
    if (order.validationId) {
      if (order.validationId !== payment.val_id) fail(409, "Another payment is linked to this order; review manually.");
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
    // A harvest could sell out or be cancelled while the buyer is paying.
    // Accepting this payment must not oversell. Flag actual paid orders for refund review.
    if (!["Awaiting payment", "Failed"].includes(order.status) || !batch || !validQuantity(batch, order.quantity)) {
      fields.status = "Cancelled";
      fields.paymentStatus = "Refund pending";
    } else {
      // The transaction and MongoDB's conditional update prevent concurrent
      // payments from selling the same kilograms twice.
      const result = await batches.updateOne(
        { _id: batch._id, status: "Open", $expr: { $lte: [{ $add: ["$bookedKg", order.quantity] }, "$totalKg"] } },
        { $inc: { bookedKg: order.quantity } }, { session },
      );
      if (result.modifiedCount !== 1) {
        fields.status = "Cancelled";
        fields.paymentStatus = "Refund pending";
      } else {
        fields.status = "Confirmed";
        fields.paymentStatus = "Paid";
      }
    }
    await orders.updateOne({ _id: order._id }, { $set: fields }, { session });
    return { ...order, ...fields };
  }));
}
