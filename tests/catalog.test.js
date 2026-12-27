import test from "node:test";
import assert from "node:assert/strict";
import { listOpenBatches } from "../modules/batches/batch.service.js";

test("the catalog applies filters, stable price sorting and page boundaries in its MongoDB query", async () => {
  const calls = {};
  const collection = {
    find(query) {
      calls.query = query;
      const cursor = {
        sort(value) { calls.sort = value; return cursor; },
        skip(value) { calls.skip = value; return cursor; },
        limit(value) { calls.limit = value; return cursor; },
        async toArray() { return [{ title: "Sample mango" }]; },
      };
      return cursor;
    },
    async countDocuments(query) { assert.deepEqual(query, calls.query); return 10; },
  };

  const result = await listOpenBatches(collection, { search: "mango.*", category: "Fruit", district: "Rajshahi", sort: "price-asc", page: "2" });
  assert.equal(calls.query.status, "Open");
  assert.equal(calls.query.category, "Fruit");
  assert.equal(calls.query.district, "Rajshahi");
  assert.equal(calls.query.$or[0].title.$regex, "mango\\.\\*");
  assert.deepEqual(calls.sort, { pricePerKg: 1, _id: 1 });
  assert.equal(calls.skip, 9);
  assert.equal(calls.limit, 9);
  assert.equal(result.totalPages, 2);
});

test("fractional or excessive pagination is rejected before accessing MongoDB", async () => {
  await assert.rejects(listOpenBatches({}, { page: "1.5" }), /pagination/i);
  await assert.rejects(listOpenBatches({}, { limit: "500" }), /pagination/i);
});
