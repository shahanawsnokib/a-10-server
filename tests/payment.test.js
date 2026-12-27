import test from "node:test";
import assert from "node:assert/strict";
import { confirmPayment } from "../services/confirm-payment.js";

// A small in-memory stand-in for MongoDB. These tests verify the service logic
// without needing a database or sending a request to the payment gateway.
function fixture(overrides = {}) {
  const order = {
    _id: "order", batchId: "batch", transactionId: "1234567890abcdef12345678",
    status: "Awaiting payment", paymentStatus: "Not paid", totalPaisa: 60000, quantity: 5,
  };
  const batch = { _id: "batch", status: "Open", totalKg: 100, bookedKg: 40, minimumOrderKg: 1, ...overrides };
  const db = {
    collection(name) {
      if (name === "orders") return {
        findOne: async (filter) => filter.transactionId === order.transactionId ? { ...order } : null,
        updateOne: async (filter, update) => { Object.assign(order, update.$set); return { modifiedCount: 1 }; },
      };
      return {
        findOne: async () => ({ ...batch }),
        updateOne: async (filter, update) => { batch.bookedKg += update.$inc.bookedKg; return { modifiedCount: 1 }; },
      };
    },
  };
  const client = { withSession: (callback) => callback({ withTransaction: (operation) => operation({}) }) };
  const paymentWrites = [];
  const Payment = { updateOne: async (...args) => { paymentWrites.push(args); } };
  const payment = { tran_id: order.transactionId, val_id: "test-validation-id", amount: "600.00", currency: "BDT", risk_level: "0" };
  const confirm = (value = payment) => confirmPayment(db, client, Payment, value);
  return { confirm, payment, order, batch, paymentWrites };
}

test("validated payment confirms the order and books stock only once", async () => {
  const { confirm, order, batch, paymentWrites } = fixture();
  await confirm();
  assert.equal(order.status, "Confirmed");
  assert.equal(order.paymentStatus, "Paid");
  assert.equal(batch.bookedKg, 45);
  await confirm();
  assert.equal(batch.bookedKg, 45);
  assert.deepEqual(paymentWrites[0][0], { tranId: order.transactionId, status: "VALID" });
  assert.equal(paymentWrites[0][1].$setOnInsert.amount, 600);
  assert.equal(paymentWrites[0][2].runValidators, true);
  assert.ok(paymentWrites[0][2].session);
});

test("late payment without enough stock becomes refund pending", async () => {
  const { confirm, order, batch } = fixture({ bookedKg: 99 });
  await confirm();
  assert.equal(order.status, "Cancelled");
  assert.equal(order.paymentStatus, "Refund pending");
  assert.equal(batch.bookedKg, 99);
});

test("amount mismatch does not confirm an order", async () => {
  const { confirm, payment, order, batch, paymentWrites } = fixture();
  await assert.rejects(confirm({ ...payment, amount: "1.00" }), /did not match/);
  assert.equal(paymentWrites.length, 0);
  assert.equal(order.paymentStatus, "Not paid");
  assert.equal(batch.bookedKg, 40);
});

test("gateway risk flag requires manual review without booking stock", async () => {
  const { confirm, payment, order, batch } = fixture();
  await confirm({ ...payment, risk_level: "1" });
  assert.equal(order.paymentStatus, "Review pending");
  assert.equal(batch.bookedKg, 40);
});
