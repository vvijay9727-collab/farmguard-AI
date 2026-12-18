import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import SmsLog from "../models/SmsLog.js";
import { notify } from "../services/notificationService.js";
import { runReminderChecks } from "../services/reminderService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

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
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/farmguard_ai"
  );

  // Register Farmer (Telugu, opts into SMS via DB flag for log verification) and Buyer (Hindi)
  const f1 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Notif Farmer",
      mobile: `9831${suffix}`,
      location: "Guntur",
      password: "Password123",
      role: "farmer",
      preferredLanguage: "te",
    },
  });
  assert.equal(f1.status, 201);
  const f1Token = f1.data.token;
  const f1Id = f1.data.user.id;

  // Enable smsNotifications directly on the opted-in farmer to verify SMS_PROVIDER=none logging
  await jsonReq("/auth/update-profile", {
    method: "PUT",
    token: f1Token,
    body: { smsNotifications: true },
  });

  const b1 = await jsonReq("/auth/register", {
    method: "POST",
    body: {
      name: "Notif Buyer",
      mobile: `9832${suffix}`,
      location: "Hyderabad",
      password: "Password123",
      role: "buyer",
      buyerType: "retailer",
      preferredLanguage: "hi",
    },
  });
  assert.equal(b1.status, 201);
  const b1Token = b1.data.token;
  const b1Id = b1.data.user.id;

  const prod = await createProduct(f1Token, {
    productName: `Notif Paddy ${suffix}`,
    category: "grains",
    quantity: 50,
    unit: "quintal",
    pricePerUnit: 2300,
    harvestDate: "2026-12-10",
    location: "Guntur",
  });

  // 1. Request -> Counter -> Messages (anti-spam) -> Counter -> Accept
  const req1 = await jsonReq("/requests", {
    method: "POST",
    token: b1Token,
    body: { productId: prod.id, quantity: 10, proposedPrice: 2200 },
  });
  assert.equal(req1.status, 201);
  const req1Id = req1.data.request.id;

  await jsonReq(`/requests/${req1Id}/counter`, {
    method: "POST",
    token: f1Token,
    body: { pricePerUnit: 2280, quantity: 10 },
  });

  // Send 2 consecutive messages from Buyer -> Farmer should get ONE grouped unread message notification
  await jsonReq("/messages", {
    method: "POST",
    token: b1Token,
    body: { purchaseRequestId: req1Id, content: "Message 1" },
  });
  await jsonReq("/messages", {
    method: "POST",
    token: b1Token,
    body: { purchaseRequestId: req1Id, content: "Message 2" },
  });

  await jsonReq(`/requests/${req1Id}/counter`, {
    method: "POST",
    token: b1Token,
    body: { pricePerUnit: 2250, quantity: 10 },
  });

  const acc = await jsonReq(`/requests/${req1Id}/accept`, {
    method: "POST",
    token: f1Token,
  });
  assert.equal(acc.status, 200);
  const order1Id = acc.data.order.id;

  // Collection propose (Buyer) -> Confirm (Farmer) -> Status change -> Payment
  await jsonReq(`/orders/${order1Id}/collection`, {
    method: "PUT",
    token: b1Token,
    body: {
      method: "buyer_pickup",
      scheduledAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      place: "Guntur Farm",
    },
  });
  await jsonReq(`/orders/${order1Id}/collection/confirm`, {
    method: "POST",
    token: f1Token,
  });
  await jsonReq(`/orders/${order1Id}/status`, {
    method: "PATCH",
    token: f1Token,
    body: { status: "ready_for_pickup" },
  });
  await jsonReq(`/orders/${order1Id}/payment`, {
    method: "PATCH",
    token: f1Token,
  });

  // Reject & Cancel flows
  const req2 = await jsonReq("/requests", {
    method: "POST",
    token: b1Token,
    body: { productId: prod.id, quantity: 5, proposedPrice: 2000 },
  });
  await jsonReq(`/requests/${req2.data.request.id}/reject`, {
    method: "POST",
    token: f1Token,
    body: { reason: "Too low" },
  });

  const req3 = await jsonReq("/requests", {
    method: "POST",
    token: b1Token,
    body: { productId: prod.id, quantity: 5, proposedPrice: 2300 },
  });
  await jsonReq(`/requests/${req3.data.request.id}/cancel`, {
    method: "POST",
    token: b1Token,
  });

  const req4 = await jsonReq("/requests", {
    method: "POST",
    token: b1Token,
    body: { productId: prod.id, quantity: 5, proposedPrice: 2300 },
  });
  const acc2 = await jsonReq(`/requests/${req4.data.request.id}/accept`, {
    method: "POST",
    token: f1Token,
  });
  await jsonReq(`/orders/${acc2.data.order.id}/cancel`, {
    method: "POST",
    token: b1Token,
  });

  // Check Farmer notifications (Telugu, right types, anti-spam new_message count = 2)
  const fNotifsRes = await jsonReq("/notifications?limit=30", { token: f1Token });
  assert.equal(fNotifsRes.status, 200);
  const fTypes = fNotifsRes.data.notifications.map((n) => n.type);
  assert.ok(fTypes.includes("new_purchase_request"));
  assert.ok(fTypes.includes("buyer_counter_offer"));
  assert.ok(fTypes.includes("buyer_cancelled_request"));
  assert.ok(fTypes.includes("collection_proposed"));
  assert.ok(fTypes.includes("order_cancelled"));
  assert.equal(fTypes.includes("farmer_counter_offer"), false);
  assert.equal(fTypes.includes("farmer_accepted_request"), false);

  const fMsgNotifs = fNotifsRes.data.notifications.filter(
    (n) => n.type === "new_message"
  );
  assert.equal(fMsgNotifs.length, 1);
  assert.equal(fMsgNotifs[0].params.messageCount, 2);
  assert.equal(fMsgNotifs[0].language, "te");
  console.log("PASS 1: Farmer notifications in Telugu + anti-spam message grouping verified");

  // Check Buyer notifications (Hindi, right types, actor never notified)
  const bNotifsRes = await jsonReq("/notifications?limit=30", { token: b1Token });
  assert.equal(bNotifsRes.status, 200);
  const bTypes = bNotifsRes.data.notifications.map((n) => n.type);
  assert.ok(bTypes.includes("farmer_counter_offer"));
  assert.ok(bTypes.includes("farmer_accepted_request"));
  assert.ok(bTypes.includes("farmer_rejected_request"));
  assert.ok(bTypes.includes("collection_confirmed"));
  assert.ok(bTypes.includes("order_status_changed"));
  assert.ok(bTypes.includes("payment_marked_by_farmer"));
  assert.equal(bTypes.includes("new_purchase_request"), false);
  assert.equal(bTypes.includes("buyer_counter_offer"), false);
  assert.equal(bNotifsRes.data.notifications[0].language, "hi");
  console.log("PASS 2: Buyer notifications in Hindi + actor never notified verified");

  // 2. Unread count, mark-as-read, cross-user 403 isolation
  const fUnreadBefore = await jsonReq("/notifications/unread-count", { token: f1Token });
  assert.ok(fUnreadBefore.data.unreadCount >= 5);

  const oneFarmerNotifId = fNotifsRes.data.notifications[0].id;
  // Buyer cannot mark Farmer's notification as read
  const crossMark = await jsonReq(`/notifications/${oneFarmerNotifId}/read`, {
    method: "PATCH",
    token: b1Token,
  });
  assert.equal(crossMark.status, 403);

  await jsonReq(`/notifications/${oneFarmerNotifId}/read`, {
    method: "PATCH",
    token: f1Token,
  });
  const fUnreadAfterOne = await jsonReq("/notifications/unread-count", { token: f1Token });
  assert.equal(fUnreadAfterOne.data.unreadCount, fUnreadBefore.data.unreadCount - 1);

  await jsonReq("/notifications/read-all", { method: "PATCH", token: f1Token });
  const fUnreadAfterAll = await jsonReq("/notifications/unread-count", { token: f1Token });
  assert.equal(fUnreadAfterAll.data.unreadCount, 0);
  console.log("PASS 3: Unread count, mark-as-read, mark-all, and cross-user 403 verified");

  // 3. Scheduled reminders (harvest in 2 days + confirmed collection tomorrow) run TWICE -> sent ONCE
  const twoDaysLater = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  const cropRes = await jsonReq("/crops", {
    method: "POST",
    token: f1Token,
    body: {
      cropName: `ReminderCrop ${suffix}`,
      plantingDate: "2026-06-01",
      expectedHarvestDate: twoDaysLater.toISOString().slice(0, 10),
      status: "growing",
    },
  });
  assert.equal(cropRes.status, 201);

  // Set order1 collection scheduled tomorrow (< 24h)
  const tomorrow = new Date(Date.now() + 16 * 3600 * 1000);
  await jsonReq(`/orders/${order1Id}/collection`, {
    method: "PUT",
    token: b1Token,
    body: {
      method: "buyer_pickup",
      scheduledAt: tomorrow.toISOString(),
      place: "Guntur Farm Gate",
    },
  });
  await jsonReq(`/orders/${order1Id}/collection/confirm`, {
    method: "POST",
    token: f1Token,
  });

  const rem1 = await runReminderChecks();
  assert.ok(rem1.harvestSent >= 1);
  assert.ok(rem1.collectionSent >= 1);

  const rem2 = await runReminderChecks();
  assert.equal(rem2.harvestSent, 0);
  assert.equal(rem2.collectionSent, 0);
  console.log("PASS 4: Harvest & Collection reminders sent once even when cron job runs twice");

  // 4. Resilience: if Notification.create throws, notify() catches and never breaks caller
  const origCreate = Notification.create.bind(Notification);
  Notification.create = async () => {
    throw new Error("Simulated notification DB error");
  };
  let threw = false;
  try {
    const resNull = await notify(f1Id, "new_purchase_request", {
      productName: "ResilienceTest",
      quantity: 1,
      unit: "kg",
      price: 100,
    });
    assert.equal(resNull, null);
  } catch {
    threw = true;
  } finally {
    Notification.create = origCreate;
  }
  assert.equal(threw, false);
  console.log("PASS 5: Notification failure never breaks main action");

  // 5. SMS_PROVIDER=none -> SmsLog shows "not_configured", zero "sent"/"delivered", webhook returns 501
  const smsStatus = await jsonReq("/notifications/sms-status", { token: f1Token });
  assert.equal(smsStatus.status, 200);
  assert.equal(smsStatus.data.smsProvider, "none");
  assert.equal(smsStatus.data.smsConfigured, false);

  const logs = await SmsLog.find({ userId: f1Id });
  assert.ok(logs.length > 0);
  for (const log of logs) {
    assert.equal(log.status, "not_configured");
  }

  const webhookRes = await jsonReq("/notifications/sms-webhook", {
    method: "POST",
    body: { providerMessageId: "fake", status: "delivered" },
  });
  assert.equal(webhookRes.status, 501);
  console.log(
    `PASS 6: SMS_PROVIDER=none verified (${logs.length} SmsLog entries all 'not_configured', webhook 501)`
  );

  // Confirm zero admin notifications exist
  const adminNotifs = await Notification.countDocuments({
    type: /admin|report|registration|platform/i,
  });
  assert.equal(adminNotifs, 0);
  console.log("PASS 7: Zero admin/registration/platform notifications verified");

  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error("TEST FAILED:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
