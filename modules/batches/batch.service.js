import { fail } from "../../utils/http.js";

// The ID breaks ties so rows with the same price or date keep a stable order.
const sorts = {
  "price-asc": { pricePerKg: 1, _id: 1 },
  "price-desc": { pricePerKg: -1, _id: 1 },
  "harvest-asc": { harvestDate: 1, _id: 1 },
  latest: { createdAt: -1, _id: -1 },
};

function readPage(value, fallback, max) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) fail(400, "Enter valid pagination values.");
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) fail(400, "Pagination value is out of range.");
  return number;
}

export async function listOpenBatches(collection, params) {
  const page = readPage(params.page, 1, 100000);
  const limit = readPage(params.limit, 9, 30);
  const hasKnownSort = typeof params.sort === "string" && Object.hasOwn(sorts, params.sort);
  const sort = hasKnownSort ? sorts[params.sort] : sorts.latest;
  const offset = (page - 1) * limit;
  const query = { status: "Open" };
  if (typeof params.category === "string" && params.category) query.category = params.category;
  if (typeof params.district === "string" && params.district) query.district = params.district;
  if (params.inStock === "true") query.$expr = { $lt: ["$bookedKg", "$totalKg"] };
  if (typeof params.search === "string" && params.search.trim()) {
    // Escape special characters so a search like "Mango (large)" is literal.
    const pattern = params.search.trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { title: { $regex: pattern, $options: "i" } },
      { crop: { $regex: pattern, $options: "i" } },
    ];
  }
  const [batches, total] = await Promise.all([
    collection.find(query).sort(sort).skip(offset).limit(limit).toArray(),
    collection.countDocuments(query),
  ]);
  return { batches, total, page, totalPages: Math.ceil(total / limit) };
}
