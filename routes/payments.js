import { Router } from "express";
import { verifyIdentity, loadUser, requireRole } from "../middleware/auth.js";
import { objectId, fail, text } from "../utils/http.js";
import { validQuantity } from "../utils/harvest.js";
import { createCheckout, validateCheckout } from "../services/sslcommerz.js";
import { confirmPayment } from "../services/confirm-payment.js";

const router = Router();

// Only the owner of an unpaid order can initiate its checkout session.
router.post("/:id/start", verifyIdentity, loadUser, requireRole("buyer"), async (req, res) => {
  if (!process.env.SSL_STORE_ID || !process.env.SSL_STORE_PASSWORD) fail(503, "SSLCommerz sandbox is not configured.");
  const db = req.app.locals.db;
  const orders = db.collection("orders");
  const filter = { _id: objectId(req.params.id), buyerId: req.user._id, status: "Awaiting payment", paymentStatus: "Not paid" };
  const order = await orders.findOne(filter);
  if (!order) fail(404, "Unpaid order not found.");
  const batch = await db.collection("batches").findOne({ _id: order.batchId });
  if (!batch || !validQuantity(batch, order.quantity) || batch.pricePerKg !== order.pricePerKg || batch.deliveryCharge !== order.deliveryCharge) {
    fail(409, "The harvest availability or price changed. Create a new order.");
  }
  if (order.checkoutUrl) return res.json({ checkoutUrl: order.checkoutUrl, sandbox: true });
  const postcode = text(req.body.postcode, "Postal code", 10);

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
});

// IPN and success callbacks arrive from the gateway, not the signed-in buyer.
// Their authenticity is determined by a server-to-server validation request.
async function validatedOrder(req) {
  const payment = await validateCheckout(req.body.val_id);
  return confirmPayment(req.app.locals.db, req.app.locals.mongoClient, payment);
}

router.post("/ipn", async (req, res) => {
  await validatedOrder(req);
  res.json({ received: true });
});

function redirectToPayments(res, result) {
  const client = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");
  res.redirect(303, `${client}/dashboard/buyer/payments?payment=${result}`);
}

router.post("/success", async (req, res) => {
  const order = await validatedOrder(req);
  redirectToPayments(res, order.paymentStatus === "Paid" ? "confirmed" : "review");
});

// A failed/cancelled browser redirect is not authoritative. A later valid IPN
// could still arrive, so these endpoints only navigate back to the frontend.
router.post("/fail", (req, res) => redirectToPayments(res, "failed"));
router.post("/cancel", (req, res) => redirectToPayments(res, "cancelled"));

export default router;
