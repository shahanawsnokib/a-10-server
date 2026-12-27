import { fail, objectId, optionalText, record, text } from "../../utils/http.js";
import { validQuantity, withinHarvestWindow } from "../../utils/harvest.js";
import { createCheckout, validateCheckout } from "../../services/sslcommerz.js";
import { recordPayment } from "./payment.service.js";
import { confirmPayment } from "../../services/confirm-payment.js";


export async function getSandboxStatus(_req, res) {
  res.set("Cache-Control", "no-store").json({
    configured: Boolean(process.env.SSL_STORE_ID && process.env.SSL_STORE_PASSWORD),
    sandbox: true,
  });
}

// Only the owner of an unpaid order can initiate its checkout session.
export async function startCheckout(req, res) {
  if (!process.env.SSL_STORE_ID || !process.env.SSL_STORE_PASSWORD) fail(503, "SSLCommerz sandbox is not configured.");
  const db = req.app.locals.db;
  const orders = db.collection("orders");
  const filter = {
    _id: objectId(req.params.id),
    buyerId: req.user._id,
    status: "Awaiting payment",
    paymentStatus: "Not paid",
  };
  const order = await orders.findOne(filter);
  if (!order) fail(404, "Unpaid order not found.");

  // A buyer may return to an order after the operator changed its batch.
  // Start checkout only when today's price and stock still match the order.
  const batch = await db.collection("batches").findOne({ _id: order.batchId });
  if (batch && !withinHarvestWindow(batch.harvestDate)) {
    fail(409, "The pre-order window for this harvest has closed.");
  }
  const priceMatches = batch?.pricePerKg === order.pricePerKg &&
    batch?.deliveryCharge === order.deliveryCharge;
  if (!batch || !validQuantity(batch, order.quantity) || !priceMatches) {
    fail(409, "The harvest availability or price changed. Create a new order.");
  }
  if (order.checkoutUrl) return res.json({ checkoutUrl: order.checkoutUrl, sandbox: true });
  const postcode = text(req.body.postcode, "Postal code", 10);
  if (order.buyerEmail.length > 50) fail(400, "SSLCommerz requires a receipt email of 50 characters or fewer.");

  // Claim this order before contacting the gateway, preventing two tabs from
  // opening independent sessions for the same transaction reference.
  const claimed = await orders.findOneAndUpdate(
    { ...filter, sessionStartedAt: { $exists: false } },
    { $set: { sessionStartedAt: new Date(), postcode } }, { returnDocument: "after" },
  );
  if (!claimed) fail(409, "A checkout was already started. Contact support if it did not open.");
  // If a network failure happens, the remote session might still exist. Do not
  // retry automatically; reconciliation is safer than opening duplicate sessions.
  const checkoutUrl = await createCheckout(claimed);
  await orders.updateOne({ _id: claimed._id }, { $set: { checkoutUrl } });
  res.json({ checkoutUrl, sandbox: true });
}

// IPN and success callbacks arrive from the gateway, not the signed-in buyer.
// Their authenticity is determined by a server-to-server validation request.
async function validatedOrder(req) {
  const payment = await validateCheckout(req.body.val_id);
  const { db, mongoClient, models } = req.app.locals;
  return confirmPayment(db, mongoClient, models.Payment, payment);
}

export async function receiveIpn(req, res) {
  await validatedOrder(req);
  res.json({ received: true });
}

function redirectToPayments(res, result, transactionId) {
  const client = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");
  const order = typeof transactionId === "string" && /^[a-f\d]{24}$/i.test(transactionId)
    ? `?order=${encodeURIComponent(transactionId)}` : "";
  res.redirect(303, `${client}/payment/${result}${order}`);
}

export async function paymentSuccess(req, res) {
  const order = await validatedOrder(req);
  redirectToPayments(res, "success", order.transactionId);
}

// Browser notifications record checkout outcomes, but only validation can confirm payment.
async function finishUnpaid(req, res, status, result) {
  const tranId = optionalText(req.body.tran_id, "Transaction ID", 50);
  if (/^[a-f\d]{24}$/i.test(tranId)) {
    const { db, mongoClient, models } = req.app.locals;
    await mongoClient.withSession(session => session.withTransaction(async () => {
      const orders = db.collection("orders");
      const order = await orders.findOne({ transactionId: tranId, sessionStartedAt: { $exists: true } }, { session });
      if (!order || order.validationId) return;
      await recordPayment(models.Payment, order, status, null, session);
      await orders.updateOne({ _id: order._id, status: "Awaiting payment" }, { $set: { status: "Failed" } }, { session });
    }));
  }
  redirectToPayments(res, result, tranId);
}
export function paymentFail(req, res) { return finishUnpaid(req, res, "FAILED", "fail"); }
export function paymentCancel(req, res) { return finishUnpaid(req, res, "CANCELLED", "cancel"); }

export async function listMyPayments(req, res) {
  const payments = await req.app.locals.db.collection("payments").find({ buyerId: req.user._id }).sort({ createdAt: -1 }).toArray();
  res.json(payments.map(record));
}

export async function listAllPayments(req, res) {
  const payments = await req.app.locals.db.collection("payments").find().sort({ createdAt: -1 }).limit(200).toArray();
  res.json(payments.map(record));
}

