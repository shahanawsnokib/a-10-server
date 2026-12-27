

export async function getDashboardStats(req, res) {
  const db = req.app.locals.db;
  const orders = db.collection("orders");
  const batches = db.collection("batches");
  const role = req.user.role;
  const batchFilter = role === "operator" ? { operatorId: req.user._id } : {};
  const orderFilter = role === "buyer" ? { buyerId: req.user._id }
    : role === "operator" ? { batchId: { $in: await batches.distinct("_id", batchFilter) } } : {};

  const [orderGroups, batchGroups, revenue, userGroups, pendingOperators] = await Promise.all([
    orders.aggregate([{ $match: orderFilter }, { $group: {
      _id: "$status", count: { $sum: 1 },
      kgPurchased: { $sum: { $cond: [{ $eq: ["$paymentStatus", "Paid"] }, "$quantity", 0] } },
      paidPaisa: { $sum: { $cond: [{ $eq: ["$paymentStatus", "Paid"] }, "$totalPaisa", 0] } },
    } }]).toArray(),
    role === "buyer" ? [] : batches.aggregate([{ $match: batchFilter }, { $group: {
      _id: "$status", count: { $sum: 1 }, kgSold: { $sum: "$bookedKg" },
    } }]).toArray(),
    role === "buyer" ? [] : db.collection("payments").aggregate([
      { $match: { status: "VALID", ...orderFilter } },
      { $group: { _id: null, totalPaisa: { $sum: { $round: [{ $multiply: ["$amount", 100] }, 0] } } } },
    ]).toArray(),
    role === "admin" ? db.collection("users").aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]).toArray() : [],
    role === "admin" ? db.collection("users").countDocuments({ role: "operator", verified: { $ne: true }, isVerified: { $ne: true }, disabled: { $ne: true } }) : 0,
  ]);
  const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
  res.json({
    totalOrders: sum(orderGroups, "count"),
    activeOrders: sum(orderGroups.filter(row => ["Confirmed", "Dispatched"].includes(row._id)), "count"),
    kgPurchased: sum(orderGroups, "kgPurchased"),
    totalBatches: sum(batchGroups, "count"),
    openBatches: batchGroups.find(row => row._id === "Open")?.count || 0,
    kgSold: sum(batchGroups, "kgSold"),
    totalPaisa: role === "buyer" ? sum(orderGroups, "paidPaisa") : revenue[0]?.totalPaisa || 0,
    totalUsers: sum(userGroups, "count"), totalOperators: userGroups.find(row => row._id === "operator")?.count || 0,
    pendingOperators,
    chart: orderGroups.map(row => ({ label: row._id, value: row.count })),
  });
}

