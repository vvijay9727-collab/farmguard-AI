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

async function run() {
  // Register Farmer, Buyer, and Third User (other buyer)
  const f1 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Msg Farmer",
      mobile: `9821${suffix}`,
      email: `msgf_${suffix}@example.com`,
      location: "Guntur",
      password: "Password123",
      role: "farmer",
    },
  });
  assert.equal(f1.status, 201);
  const f1Token = f1.data.token;

  const b1 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Msg Buyer",
      mobile: `9822${suffix}`,
      email: `msgb_${suffix}@example.com`,
      location: "Hyderabad",
      password: "Password123",
      role: "buyer",
      buyerType: "retailer",
    },
  });
  assert.equal(b1.status, 201);
  const b1Token = b1.data.token;

  const b3 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Intruder User",
      mobile: `9823${suffix}`,
      location: "Chennai",
      password: "Password123",
      role: "buyer",
      buyerType: "individual",
    },
  });
  assert.equal(b3.status, 201);
  const b3Token = b3.data.token;

  // Create product and purchase request
  const prod = await createProduct(f1Token, {
    productName: `Turmeric ${suffix}`,
    category: "spices",
    quantity: 20,
    unit: "quintal",
    pricePerUnit: 8500,
    harvestDate: "2026-12-12",
    location: "Guntur",
  });

  const reqRes = await jsonReq("/requests", {
    method: "POST",
    token: b1Token,
    body: { productId: prod.id, quantity: 5, proposedPrice: 8500 },
  });
  assert.equal(reqRes.status, 201);
  const reqId = reqRes.data.request.id;

  // 1. Validation: empty and >1000 chars rejected; HTML tags sanitized
  assert.equal(
    (await jsonReq("/messages", {
      method: "POST",
      token: b1Token,
      body: { purchaseRequestId: reqId, content: "   " },
    })).status,
    400
  );
  assert.equal(
    (await jsonReq("/messages", {
      method: "POST",
      token: b1Token,
      body: { purchaseRequestId: reqId, content: "a".repeat(1001) },
    })).status,
    400
  );
  const cleanMsg = await jsonReq("/messages", {
    method: "POST",
    token: b1Token,
    body: {
      purchaseRequestId: reqId,
      content: "Hello <script>alert(1)</script> farmer!",
    },
  });
  assert.equal(cleanMsg.status, 201);
  assert.equal(cleanMsg.data.message.content.includes("<"), false);
  console.log("PASS 1: Empty & >1000 char messages rejected (400); tags sanitized");

  // 2. Farmer replies on request, marks read, checks conversations & unread count
  const convForFarmer = await jsonReq("/messages/conversations", { token: f1Token });
  assert.equal(convForFarmer.status, 200);
  assert.equal(convForFarmer.data.totalUnreadCount, 1);

  await jsonReq(`/messages/conversation/${reqId}/read`, {
    method: "PATCH",
    token: f1Token,
  });
  const convAfterRead = await jsonReq("/messages/conversations", { token: f1Token });
  assert.equal(convAfterRead.data.totalUnreadCount, 0);

  const farmerReply = await jsonReq("/messages", {
    method: "POST",
    token: f1Token,
    body: { purchaseRequestId: reqId, content: "Yes, available for pickup!" },
  });
  assert.equal(farmerReply.status, 201);
  console.log("PASS 2: Request chat, unread count, and mark-as-read verified");

  // 3. Third user cannot read or send messages in the conversation (403)
  assert.equal(
    (await jsonReq(`/messages/conversation/${reqId}`, { token: b3Token })).status,
    403
  );
  assert.equal(
    (await jsonReq("/messages", {
      method: "POST",
      token: b3Token,
      body: { purchaseRequestId: reqId, content: "Snooping" },
    })).status,
    403
  );
  console.log("PASS 3: Third user blocked from reading or sending in conversation (403)");

  // 4. Accept request -> Order created -> Check NO phone or email leaks without consent
  const accRes = await jsonReq(`/requests/${reqId}/accept`, {
    method: "POST",
    token: f1Token,
  });
  assert.equal(accRes.status, 200);
  const orderId = accRes.data.order.id;

  const orderNoConsent = await jsonReq(`/orders/${orderId}`, { token: b1Token });
  assert.equal(orderNoConsent.status, 200);
  assert.equal(orderNoConsent.data.order.farmer.mobile, undefined);
  assert.equal(orderNoConsent.data.order.buyer.mobile, undefined);
  assert.equal(JSON.stringify(orderNoConsent.data.order).includes(`msgf_${suffix}@example.com`), false);
  assert.equal(JSON.stringify(orderNoConsent.data.order).includes(`9821${suffix}`), false);
  console.log("SAMPLE_ORDER_NO_CONSENT:", JSON.stringify(orderNoConsent.data.order));
  console.log("PASS 4: Order detail leaks NO phone number or email without consent");

  // 5. Phone consent toggle: Farmer shares -> Buyer sees phone -> Farmer revokes -> Hidden again
  await jsonReq(`/orders/${orderId}/contact-consent`, {
    method: "PATCH",
    token: f1Token,
    body: { sharePhone: true },
  });
  const orderWithConsent = await jsonReq(`/orders/${orderId}`, { token: b1Token });
  assert.equal(orderWithConsent.data.order.farmer.mobile, `9821${suffix}`);
  assert.equal(orderWithConsent.data.order.buyer.mobile, undefined);

  await jsonReq(`/orders/${orderId}/contact-consent`, {
    method: "PATCH",
    token: f1Token,
    body: { sharePhone: false },
  });
  const orderRevoked = await jsonReq(`/orders/${orderId}`, { token: b1Token });
  assert.equal(orderRevoked.data.order.farmer.mobile, undefined);
  console.log("PASS 5: Per-order phone sharing consent & revocation verified");

  // 6. Collection details proposed by Buyer -> confirmed by Farmer -> status becomes collection_scheduled
  const proposeRes = await jsonReq(`/orders/${orderId}/collection`, {
    method: "PUT",
    token: b1Token,
    body: {
      method: "buyer_pickup",
      scheduledAt: "2026-12-22T10:30:00.000Z",
      place: "Guntur Main Mandi Gate",
      notes: "Will bring weighing scale",
    },
  });
  assert.equal(proposeRes.status, 200);
  assert.equal(proposeRes.data.order.collectionDetails.proposedBy, "buyer");
  assert.equal(proposeRes.data.order.status, "accepted");

  // Buyer cannot confirm their own proposal
  assert.equal(
    (await jsonReq(`/orders/${orderId}/collection/confirm`, {
      method: "POST",
      token: b1Token,
    })).status,
    400
  );

  // Farmer confirms -> status moves to collection_scheduled
  const confirmRes = await jsonReq(`/orders/${orderId}/collection/confirm`, {
    method: "POST",
    token: f1Token,
  });
  assert.equal(confirmRes.status, 200);
  assert.equal(confirmRes.data.order.collectionDetails.confirmedBy, "farmer");
  assert.equal(confirmRes.data.order.status, "collection_scheduled");
  console.log("PASS 6: Collection proposed by Buyer, confirmed by Farmer -> status collection_scheduled");

  // 7. Chat on orderId works & returns oldest-first
  const orderMsg = await jsonReq("/messages", {
    method: "POST",
    token: b1Token,
    body: { orderId, content: "See you at 10:30 AM!" },
  });
  assert.equal(orderMsg.status, 201);
  const orderThread = await jsonReq(`/messages/conversation/${orderId}`, {
    token: f1Token,
  });
  assert.equal(orderThread.status, 200);
  assert.equal(orderThread.data.messages.length, 3);
  assert.equal(
    new Date(orderThread.data.messages[0].createdAt) <=
      new Date(orderThread.data.messages[2].createdAt),
    true
  );
  console.log("PASS 7: Order chat works and returns messages oldest first");

  // 8. Rate limiting on message sending (30/min per user) -> 31st hits 429
  // Buyer already sent 2 messages (1 valid + 1 orderMsg; earlier rejected 400s also count in express-rate-limit unless skipped, so loop until 429 <= 32 attempts)
  let hit429 = false;
  for (let i = 0; i < 32; i += 1) {
    const r = await jsonReq("/messages", {
      method: "POST",
      token: b1Token,
      body: { orderId, content: `Rate test ${i}` },
    });
    if (r.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert.equal(hit429, true);
  console.log("PASS 8: Message send rate limiter enforced (429 Too Many Requests)");
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
