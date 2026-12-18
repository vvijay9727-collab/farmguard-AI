import assert from "node:assert/strict";

const BASE = process.env.TEST_API_URL || "http://localhost:5000/api";
const suffix = Date.now().toString().slice(-6);

async function jsonReq(pathUrl, { method = "GET", body, token } = {}) {
  const res = await fetch(`${BASE}${pathUrl}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function createProduct(token, fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    fd.append(k, String(v));
  }
  const res = await fetch(`${BASE}/products`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: fd,
  });
  const data = await res.json();
  assert.equal(res.status, 201);
  return data.product;
}

function assertNoContactLeak(obj) {
  const text = JSON.stringify(obj);
  assert.equal(text.includes("passwordHash"), false);
  assert.equal(text.includes("mobile"), false);
  assert.equal(text.includes("email"), false);
}

async function run() {
  // Setup Farmer 1, Farmer 2, Buyer 1, Buyer 2
  const f1 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Tx Farmer One",
      mobile: `9811${suffix}`,
      email: `txf1_${suffix}@example.com`,
      location: "Guntur",
      password: "Password123",
      role: "farmer",
    },
  });
  assert.equal(f1.status, 201);
  const f1Token = f1.data.token;

  const f2 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Tx Farmer Two",
      mobile: `9812${suffix}`,
      location: "Tenali",
      password: "Password123",
      role: "farmer",
    },
  });
  assert.equal(f2.status, 201);
  const f2Token = f2.data.token;

  const b1 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Tx Buyer One",
      mobile: `9813${suffix}`,
      email: `txb1_${suffix}@example.com`,
      location: "Hyderabad",
      password: "Password123",
      role: "buyer",
      buyerType: "wholesaler",
    },
  });
  assert.equal(b1.status, 201);
  const b1Token = b1.data.token;

  const b2 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Tx Buyer Two",
      mobile: `9814${suffix}`,
      location: "Vijayawada",
      password: "Password123",
      role: "buyer",
      buyerType: "retailer",
    },
  });
  assert.equal(b2.status, 201);
  const b2Token = b2.data.token;

  // Create Product A (50 quintals) for concurrency & negotiation tests
  const prodA = await createProduct(f1Token, {
    productName: `Paddy Concurrency ${suffix}`,
    category: "grains",
    quantity: 50,
    unit: "quintal",
    pricePerUnit: 2300,
    harvestDate: "2026-12-10",
    location: "Guntur",
  });

  // Role & rule checks
  const farmerReqAttempt = await jsonReq("/requests", {
    method: "POST",
    token: f1Token,
    body: { productId: prodA.id, quantity: 5, proposedPrice: 2300 },
  });
  assert.equal(farmerReqAttempt.status, 403);
  console.log("PASS 1: Farmer cannot create a purchase request (403)");

  // Buyer 1 requests 10 quintals
  const req1Res = await jsonReq("/requests", {
    method: "POST",
    token: b1Token,
    body: {
      productId: prodA.id,
      quantity: 10,
      proposedPrice: 2150,
      message: "Need 10 quintals",
    },
  });
  assert.equal(req1Res.status, 201);
  const req1Id = req1Res.data.request.id;
  assert.equal(req1Res.data.request.status, "pending");
  assertNoContactLeak(req1Res.data.request);

  // Duplicate open request by same buyer for same product rejected
  const dupOpenReq = await jsonReq("/requests", {
    method: "POST",
    token: b1Token,
    body: { productId: prodA.id, quantity: 5, proposedPrice: 2200 },
  });
  assert.equal(dupOpenReq.status, 409);

  // Buyer cannot accept their own offer
  const buyerSelfAccept = await jsonReq(`/requests/${req1Id}/accept`, {
    method: "POST",
    token: b1Token,
  });
  assert.equal(buyerSelfAccept.status, 400);
  console.log("PASS 2: Buyer cannot accept own offer (400) or open duplicate request (409)");

  // Cross-user access blocked (403)
  assert.equal((await jsonReq(`/requests/${req1Id}`, { token: b2Token })).status, 403);
  assert.equal((await jsonReq(`/requests/${req1Id}`, { token: f2Token })).status, 403);
  console.log("PASS 3: Unrelated buyer/farmer blocked from viewing request (403)");

  // Negotiation: Farmer counters -> Buyer counters back -> Farmer tries simultaneous double-accept
  const fCounter = await jsonReq(`/requests/${req1Id}/counter`, {
    method: "POST",
    token: f1Token,
    body: { pricePerUnit: 2250, quantity: 10, message: "2250 per quintal" },
  });
  assert.equal(fCounter.status, 200);
  assert.equal(fCounter.data.request.status, "offer_received");

  const bCounter = await jsonReq(`/requests/${req1Id}/counter`, {
    method: "POST",
    token: b1Token,
    body: { pricePerUnit: 2220, quantity: 10, message: "Final 2220" },
  });
  assert.equal(bCounter.status, 200);
  assert.equal(bCounter.data.request.status, "negotiation");
  assert.equal(bCounter.data.request.offers.length, 3);
  console.log("PASS 4: Negotiation timeline preserved all 3 offers (pending -> offer_received -> negotiation)");

  // (a) Two simultaneous accept calls create EXACTLY ONE order
  const [acc1, acc2] = await Promise.all([
    jsonReq(`/requests/${req1Id}/accept`, { method: "POST", token: f1Token }),
    jsonReq(`/requests/${req1Id}/accept`, { method: "POST", token: f1Token }),
  ]);
  const statuses = [acc1.status, acc2.status].sort();
  assert.deepEqual(statuses, [200, 409]);
  const createdOrder = acc1.status === 200 ? acc1.data.order : acc2.data.order;
  assert.equal(createdOrder.totalAmount, 22200);
  assert.equal(createdOrder.paymentMethod, "offline");
  assertNoContactLeak(createdOrder);

  // Confirm product stock dropped 50 -> 40 and only 1 order exists for farmer
  const prodAfterAcc = await jsonReq(`/products/${prodA.id}`, { token: f1Token });
  assert.equal(prodAfterAcc.data.product.quantity, 40);
  console.log("PASS 5(a): Two simultaneous accepts created exactly ONE order; stock 50 -> 40");

  // Unrelated user cannot view or change order
  assert.equal((await jsonReq(`/orders/${createdOrder.id}`, { token: b2Token })).status, 403);
  assert.equal((await jsonReq(`/orders/${createdOrder.id}`, { token: f2Token })).status, 403);
  // Buyer cannot advance order status or mark payment
  assert.equal(
    (await jsonReq(`/orders/${createdOrder.id}/status`, {
      method: "PATCH",
      token: b1Token,
      body: { status: "completed" },
    })).status,
    403
  );
  assert.equal(
    (await jsonReq(`/orders/${createdOrder.id}/payment`, {
      method: "PATCH",
      token: b1Token,
    })).status,
    403
  );

  // Farmer moves order forward to completed & marks offline payment
  for (const nextStatus of [
    "collection_scheduled",
    "ready_for_pickup",
    "in_transit",
    "completed",
  ]) {
    const stepRes = await jsonReq(`/orders/${createdOrder.id}/status`, {
      method: "PATCH",
      token: f1Token,
      body: { status: nextStatus },
    });
    assert.equal(stepRes.status, 200);
    assert.equal(stepRes.data.order.status, nextStatus);
  }
  const paidRes = await jsonReq(`/orders/${createdOrder.id}/payment`, {
    method: "PATCH",
    token: f1Token,
  });
  assert.equal(paidRes.status, 200);
  assert.equal(paidRes.data.order.paymentStatus, "marked_paid_by_farmer");
  console.log("PASS 6: Farmer progressed order to completed and marked offline payment");

  // (b) Accepting more than available stock fails
  // Remaining stock is 40. Buyer 2 requests 35, Farmer reduces stock to 20, then Farmer tries to accept 35 -> fails!
  const reqOver = await jsonReq("/requests", {
    method: "POST",
    token: b2Token,
    body: { productId: prodA.id, quantity: 35, proposedPrice: 2300 },
  });
  assert.equal(reqOver.status, 201);
  await jsonReq(`/products/${prodA.id}/quantity`, {
    method: "PATCH",
    token: f1Token,
    body: { quantity: 20 },
  });
  const overAccept = await jsonReq(`/requests/${reqOver.data.request.id}/accept`, {
    method: "POST",
    token: f1Token,
  });
  assert.equal(overAccept.status, 409);
  await jsonReq(`/requests/${reqOver.data.request.id}/cancel`, {
    method: "POST",
    token: b2Token,
  });
  console.log("PASS 7(b): Accepting more than available stock rejected (409); no order created");

  // (c) Two buyers accepting requests that together exceed stock cannot both succeed
  // Set stock to 30; Buyer 1 and Buyer 2 both request 20 (total 40 > 30); Farmer counters both so both buyers can accept simultaneously!
  await jsonReq(`/products/${prodA.id}/quantity`, {
    method: "PATCH",
    token: f1Token,
    body: { quantity: 30 },
  });
  const rB1 = await jsonReq("/requests", {
    method: "POST",
    token: b1Token,
    body: { productId: prodA.id, quantity: 20, proposedPrice: 2300 },
  });
  const rB2 = await jsonReq("/requests", {
    method: "POST",
    token: b2Token,
    body: { productId: prodA.id, quantity: 20, proposedPrice: 2300 },
  });
  assert.equal(rB1.status, 201);
  assert.equal(rB2.status, 201);
  await jsonReq(`/requests/${rB1.data.request.id}/counter`, {
    method: "POST",
    token: f1Token,
    body: { pricePerUnit: 2300, quantity: 20 },
  });
  await jsonReq(`/requests/${rB2.data.request.id}/counter`, {
    method: "POST",
    token: f1Token,
    body: { pricePerUnit: 2300, quantity: 20 },
  });

  const [b1Acc, b2Acc] = await Promise.all([
    jsonReq(`/requests/${rB1.data.request.id}/accept`, {
      method: "POST",
      token: b1Token,
    }),
    jsonReq(`/requests/${rB2.data.request.id}/accept`, {
      method: "POST",
      token: b2Token,
    }),
  ]);
  const raceStatuses = [b1Acc.status, b2Acc.status].sort();
  assert.deepEqual(raceStatuses, [200, 409]);
  const winningOrder = b1Acc.status === 200 ? b1Acc.data.order : b2Acc.data.order;
  const prodAfterRace = await jsonReq(`/products/${prodA.id}`, { token: f1Token });
  assert.equal(prodAfterRace.data.product.quantity, 10);
  console.log("PASS 8(c): Two competing 20-unit accepts on 30-unit stock: one 200, one 409; stock = 10");

  // (d) Cancelling an order restores stock ONLY ONCE (even with two concurrent cancels)
  const [c1, c2] = await Promise.all([
    jsonReq(`/orders/${winningOrder.id}/cancel`, { method: "POST", token: b1Token }),
    jsonReq(`/orders/${winningOrder.id}/cancel`, { method: "POST", token: f1Token }),
  ]);
  const cancelStatuses = [c1.status, c2.status].sort();
  assert.deepEqual(cancelStatuses, [200, 409]);
  const prodAfterCancel = await jsonReq(`/products/${prodA.id}`, { token: f1Token });
  assert.equal(prodAfterCancel.data.product.quantity, 30);
  console.log("PASS 9(d): Concurrent order cancel restored stock ONCE (10 -> 30)");
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
