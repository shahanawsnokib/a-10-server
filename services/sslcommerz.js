import { fail } from "../utils/http.js";

// This first integration is sandbox-only. Real money is not collected.
// SSLCommerz store credentials stay in Server/.env and never reach the client.
const gateway = "https://sandbox.sslcommerz.com";

function credentials() {
  if (!process.env.SSL_STORE_ID || !process.env.SSL_STORE_PASSWORD) {
    fail(503, "SSLCommerz sandbox credentials are not configured.");
  }
  return { store_id: process.env.SSL_STORE_ID, store_passwd: process.env.SSL_STORE_PASSWORD };
}

export async function createCheckout(order) {
  const serverUrl = (process.env.SERVER_URL || "http://localhost:5000").replace(/\/$/, "");
  const data = new URLSearchParams({
    ...credentials(),
    total_amount: (order.totalPaisa / 100).toFixed(2),
    currency: "BDT",
    tran_id: order.transactionId,
    success_url: `${serverUrl}/api/payments/success`,
    fail_url: `${serverUrl}/api/payments/fail`,
    cancel_url: `${serverUrl}/api/payments/cancel`,
    ipn_url: `${serverUrl}/api/payments/ipn`,
    cus_name: order.buyerName.slice(0, 50),
    cus_email: order.buyerEmail,
    cus_add1: order.address.slice(0, 50),
    cus_add2: order.address.slice(50, 100),
    cus_city: order.district,
    cus_country: "Bangladesh",
    cus_phone: order.phone.slice(0, 20),
    shipping_method: "Courier",
    ship_name: order.buyerName.slice(0, 50),
    ship_add1: order.address.slice(0, 50),
    ship_add2: order.address.slice(50, 100),
    ship_city: order.district,
    ship_country: "Bangladesh",
    // Postal code must be provided by the buyer when the payment route is enabled.
    ship_postcode: order.postcode,
    cus_postcode: order.postcode,
    product_name: order.harvestTitle,
    product_category: "Farm produce",
    product_profile: "general",
    num_of_item: "1",
  });
  const response = await fetch(`${gateway}/gwprocess/v4/api.php`, {
    method: "POST", body: data, signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) fail(502, "SSLCommerz session request did not succeed.");
  const result = await response.json();
  if (result.status !== "SUCCESS" || !result.GatewayPageURL) fail(502, "SSLCommerz did not return a checkout session.");
  const url = new URL(result.GatewayPageURL);
  if (url.protocol !== "https:" || url.hostname !== "sandbox.sslcommerz.com") fail(502, "Unexpected checkout URL.");
  return url.toString();
}

// Never trust the status, amount or transaction ID from a callback form.
// Send its validation ID directly to SSLCommerz and use the gateway's answer.
export async function validateCheckout(validationId) {
  if (typeof validationId !== "string" || !validationId.trim() || validationId.length > 100) fail(400, "Invalid payment validation ID.");
  const query = new URLSearchParams({ ...credentials(), val_id: validationId, format: "json", v: "1" });
  const response = await fetch(`${gateway}/validator/api/validationserverAPI.php?${query}`, {
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) fail(502, "SSLCommerz validation is unavailable.");
  const result = await response.json();
  if (!["VALID", "VALIDATED"].includes(result.status) || result.val_id !== validationId) fail(400, "Gateway could not validate this payment.");
  return result;
}
