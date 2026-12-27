import test from "node:test";
import assert from "node:assert/strict";
import { availableKg, batchLabel, validQuantity, orderTotalPaisa, toPaisa, canChangeStatus, validHarvestDate, todayInBangladesh, withinHarvestWindow } from "../utils/harvest.js";

const batch = { status: "Open", totalKg: 100, bookedKg: 40, minimumOrderKg: 5 };

test("calculate availability and sold-out label", () => {
  assert.equal(availableKg(batch), 60);
  assert.equal(batchLabel({ ...batch, bookedKg: 100 }), "Sold out");
  assert.equal(availableKg({ ...batch, bookedKg: 110 }), 0);
});

test("only whole quantities within the permitted range can be ordered", () => {
  assert.equal(validQuantity(batch, 5), true);
  assert.equal(validQuantity(batch, 60), true);
  for (const quantity of [0, 4, 61, 5.5, "5", NaN]) assert.equal(validQuantity(batch, quantity), false);
  assert.equal(validQuantity({ ...batch, status: "Dispatched" }, 10), false);
});

test("calculate payment amounts without floating point rounding errors", () => {
  assert.equal(toPaisa(120.5), 12050);
  assert.equal(orderTotalPaisa(3, toPaisa(120.5), toPaisa(100)), 46150);
  assert.equal(toPaisa(1.001), null);
  assert.equal(toPaisa(-1), null);
  assert.equal(toPaisa("120"), null);
});

test("enforce the allowed batch lifecycle", () => {
  assert.equal(canChangeStatus("Open", "Dispatched"), true);
  assert.equal(canChangeStatus("Open", "Cancelled"), true);
  assert.equal(canChangeStatus("Dispatched", "Delivered"), true);
  assert.equal(canChangeStatus("Open", "Delivered"), false);
  assert.equal(canChangeStatus("Delivered", "Open"), false);
});

test("reject impossible calendar dates", () => {
  assert.equal(validHarvestDate("2027-06-10"), true);
  assert.equal(validHarvestDate("2027-02-30"), false);
  assert.equal(validHarvestDate("June 10"), false);
});

test("pre-orders close at midnight after the harvest date in Bangladesh", () => {
  const beforeMidnight = todayInBangladesh(new Date("2027-06-10T17:59:59Z"));
  const afterMidnight = todayInBangladesh(new Date("2027-06-10T18:00:00Z"));
  assert.equal(withinHarvestWindow("2027-06-10", beforeMidnight), true);
  assert.equal(withinHarvestWindow("2027-06-10", afterMidnight), false);
  assert.equal(withinHarvestWindow("2027-02-30", beforeMidnight), false);
});
