export async function summarizeDashboard(db, user) {
  const orders = db.collection("orders");
  const batches = db.collection("batches");
  const isBuyer = user.role === "buyer";
  const isOperator = user.role === "operator";
  const isAdmin = user.role === "admin";

  // Operators see orders for their own batches. Buyers see orders they placed.
  // The admin overview uses the entire platform.
  const batchFilter = isOperator ? { operatorId: user._id } : {};
  let orderFilter = {};
  if (isBuyer) {
    orderFilter = { buyerId: user._id };
  } else if (isOperator) {
    const ownedBatchIds = await batches.distinct("_id", batchFilter);
    orderFilter = { batchId: { $in: ownedBatchIds } };
  }

  // Each order contributes to the status chart. Only paid orders count toward
  // kilograms purchased and buyer spending.
  const isPaid = { $eq: ["$paymentStatus", "Paid"] };
  const orderTotals = orders.aggregate([
    { $match: orderFilter },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        kgPurchased: { $sum: { $cond: [isPaid, "$quantity", 0] } },
        paidPaisa: { $sum: { $cond: [isPaid, "$totalPaisa", 0] } },
      },
    },
  ]).toArray();

  const batchTotals = isBuyer ? [] : batches.aggregate([
    { $match: batchFilter },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        kgSold: { $sum: "$bookedKg" },
      },
    },
  ]).toArray();

  // Payment history stores BDT. Convert each valid transaction to integer
  // paisa before summing it for the operator and admin revenue cards.
  const revenueTotals = isBuyer ? [] : db.collection("payments").aggregate([
    { $match: { status: "VALID", ...orderFilter } },
    {
      $group: {
        _id: null,
        totalPaisa: { $sum: { $round: [{ $multiply: ["$amount", 100] }, 0] } },
      },
    },
  ]).toArray();

  const userTotals = isAdmin ? db.collection("users").aggregate([
    { $group: { _id: "$role", count: { $sum: 1 } } },
  ]).toArray() : [];
  const pendingOperatorCount = isAdmin ? db.collection("users").countDocuments({
    role: "operator",
    verified: { $ne: true },
    isVerified: { $ne: true },
    disabled: { $ne: true },
  }) : 0;

  const [orderGroups, batchGroups, revenue, userGroups, pendingOperators] = await Promise.all([
    orderTotals, batchTotals, revenueTotals, userTotals, pendingOperatorCount,
  ]);

  const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
  const activeOrders = orderGroups.filter(row => ["Confirmed", "Dispatched"].includes(row._id));
  return {
    totalOrders: sum(orderGroups, "count"),
    activeOrders: sum(activeOrders, "count"),
    kgPurchased: sum(orderGroups, "kgPurchased"),
    totalBatches: sum(batchGroups, "count"),
    openBatches: batchGroups.find(row => row._id === "Open")?.count || 0,
    kgSold: sum(batchGroups, "kgSold"),
    totalPaisa: isBuyer ? sum(orderGroups, "paidPaisa") : revenue[0]?.totalPaisa || 0,
    totalUsers: sum(userGroups, "count"),
    totalOperators: userGroups.find(row => row._id === "operator")?.count || 0,
    pendingOperators,
    chart: orderGroups.map(row => ({ label: row._id, value: row.count })),
  };
}
