export async function recordPayment(db, order, status, gateway, session) {
  const record = {
    orderId: order._id, buyerId: order.buyerId, batchId: order.batchId,
    buyerEmail: order.buyerEmail || "", operatorEmail: order.operatorEmail || "", cropName: order.cropName || order.harvestTitle || "",
    tranId: order.transactionId, status, currency: "BDT", amount: order.totalPaisa / 100,
    cardType: String(gateway?.card_type || "").slice(0, 80), createdAt: new Date(),
    ...(gateway?.val_id ? { valId: gateway.val_id } : {}),
  };
  await db.collection("payments").updateOne(
    { tranId: record.tranId, status }, { $setOnInsert: record }, { upsert: true, session },
  );
}
