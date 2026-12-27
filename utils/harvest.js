// Pure business rules: these functions do not access Express or MongoDB.
// Keeping them separate makes the rules easier to understand and test.
export const categories = ["Fruit", "Rice & Grain", "Vegetable", "Fish", "Honey & Dairy", "Spice"];
export const roles = ["buyer", "operator", "admin"];

export function availableKg(batch) {
  return Math.max(0, batch.totalKg - batch.bookedKg);
}

export function batchLabel(batch) {
  return batch.status === "Open" && availableKg(batch) === 0 ? "Sold out" : batch.status;
}

export function validQuantity(batch, quantity) {
  return batch.status === "Open" && Number.isSafeInteger(quantity) &&
    quantity >= batch.minimumOrderKg && quantity <= availableKg(batch);
}

// Prices are stored in paisa (1 BDT = 100 paisa) for exact payment comparisons.
export function toPaisa(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 10000000) return null;
  const paisa = Math.round(value * 100);
  return Math.abs(value * 100 - paisa) < 0.00001 ? paisa : null;
}

export function orderTotalPaisa(quantity, pricePaisa, deliveryPaisa) {
  return quantity * pricePaisa + deliveryPaisa;
}

export function canChangeStatus(current, next) {
  return (current === "Open" && ["Dispatched", "Cancelled"].includes(next)) ||
    (current === "Dispatched" && next === "Delivered");
}

export function validHarvestDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function todayInBangladesh(now = new Date()) {
  // en-CA gives YYYY-MM-DD and the timezone matches the harvest location.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now);
}

export function withinHarvestWindow(harvestDate, today = todayInBangladesh()) {
  return validHarvestDate(harvestDate) && harvestDate >= today;
}
