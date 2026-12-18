import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");
const rootDir = path.resolve(backendDir, "..");

dotenv.config({ path: path.join(rootDir, ".env") });

import User from "../models/User.js";
import Product from "../models/Product.js";
import BuyerRequirement from "../models/BuyerRequirement.js";
import RequirementResponse from "../models/RequirementResponse.js";
import Order from "../models/Order.js";
import Notification from "../models/Notification.js";
import { expireOverdueRequirements } from "../services/reminderService.js";

const BASE = `http://127.0.0.1:${process.env.PORT || 5000}`;

async function jsonReq(urlPath, { method = "GET", token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log("=== Step A: Buyer Wanted List Verification ===");
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/farmguard_ai");

  const rand = String(Math.floor(10000000 + Math.random() * 89999999));
  const cleanup = { userIds: [], productIds: [], reqIds: [], orderIds: [] };

  try {
    // Register Buyer 1 (Hindi), Buyer 2 (English), Farmer 1 (Telugu), Farmer 2 (English)
    const [b1, b2, f1, f2] = await Promise.all([
      jsonReq("/api/auth/register", {
        method: "POST",
        body: {
          name: "Wanted Buyer1",
          mobile: `95${rand}`,
          password: "Password123",
          role: "buyer",
          preferredLanguage: "hi",
          location: "Hyderabad",
          buyerType: "wholesaler",
        },
      }),
      jsonReq("/api/auth/register", {
        method: "POST",
        body: {
          name: "Wanted Buyer2",
          mobile: `96${rand}`,
          password: "Password123",
          role: "buyer",
          preferredLanguage: "en",
          location: "Warangal",
        },
      }),
      jsonReq("/api/auth/register", {
        method: "POST",
        body: {
          name: "Wanted Farmer1",
          mobile: `97${rand}`,
          password: "Password123",
          role: "farmer",
          preferredLanguage: "te",
          location: "Tenali",
        },
      }),
      jsonReq("/api/auth/register", {
        method: "POST",
        body: {
          name: "Wanted Farmer2",
          mobile: `98${rand}`,
          password: "Password123",
          role: "farmer",
          preferredLanguage: "en",
          location: "Guntur",
        },
      }),
    ]);

    assert.equal(b1.status, 201);
    assert.equal(b2.status, 201);
    assert.equal(f1.status, 201);
    assert.equal(f2.status, 201);

    cleanup.userIds.push(b1.data.user.id, b2.data.user.id, f1.data.user.id, f2.data.user.id);

    const b1Token = b1.data.token;
    const b2Token = b2.data.token;
    const f1Token = f1.data.token;
    const f2Token = f2.data.token;

    // Farmer 1 creates Paddy listing (50 quintals @ 2300)
    const prod1Res = await jsonReq("/api/products", {
      method: "POST",
      token: f1Token,
      body: {
        productName: "Tenali Sona Paddy",
        category: "grains",
        quantity: 50,
        unit: "quintal",
        pricePerUnit: 2300,
        harvestDate: "2026-11-10",
        location: "Tenali",
      },
    });
    assert.equal(prod1Res.status, 201);
    const prod1Id = prod1Res.data.product.id;
    cleanup.productIds.push(prod1Id);

    // Farmer 2 creates a smaller Paddy listing (20 quintals @ 2350)
    const prod2Res = await jsonReq("/api/products", {
      method: "POST",
      token: f2Token,
      body: {
        productName: "Guntur Paddy Lot",
        category: "grains",
        quantity: 20,
        unit: "quintal",
        pricePerUnit: 2350,
        harvestDate: "2026-11-12",
        location: "Guntur",
      },
    });
    assert.equal(prod2Res.status, 201);
    const prod2Id = prod2Res.data.product.id;
    cleanup.productIds.push(prod2Id);

    // 1. Buyer 1 posts requirement: 20 quintals of Paddy (unique keyword for search)
    const uniqueCrop = `PaddyWanted_${rand}`;
    const createReq = await jsonReq("/api/requirements", {
      method: "POST",
      token: b1Token,
      body: {
        productName: uniqueCrop,
        category: "grains",
        quantity: 20,
        unit: "quintal",
        maxPricePerUnit: 2400,
        location: "Hyderabad",
        notes: "Good dry quality",
      },
    });
    assert.equal(createReq.status, 201);
    const req1Id = createReq.data.requirement.id;
    cleanup.reqIds.push(req1Id);

    // Farmer 1 sees it on /api/requirements/open with matchesMyProducts === true
    const openForF1 = await jsonReq(
      `/api/requirements/open?search=${encodeURIComponent(uniqueCrop)}`,
      { token: f1Token }
    );
    assert.equal(openForF1.status, 200);
    const f1MatchItem = openForF1.data.requirements.find((r) => r.id === req1Id);
    assert(f1MatchItem, "Farmer 1 should see requirement");
    assert.equal(f1MatchItem.matchesMyProducts, true, "Should flag matchesMyProducts");

    // 2. Farmer 1 cannot respond using Farmer 2's product (403)
    const stolenProdAttempt = await jsonReq(`/api/requirements/${req1Id}/respond`, {
      method: "POST",
      token: f1Token,
      body: { productId: prod2Id, quantityOffered: 10 },
    });
    assert.equal(stolenProdAttempt.status, 403);

    // 3. Farmer 1 responds with own product (defaults price to 2300)
    const f1Resp = await jsonReq(`/api/requirements/${req1Id}/respond`, {
      method: "POST",
      token: f1Token,
      body: { productId: prod1Id, quantityOffered: 20, message: "Ready for pickup" },
    });
    assert.equal(f1Resp.status, 201);
    assert.equal(f1Resp.data.response.pricePerUnit, 2300);
    const f1RespId = f1Resp.data.response.id;

    // 4. Farmer 1 cannot respond twice (409 duplicate guard)
    const dupResp = await jsonReq(`/api/requirements/${req1Id}/respond`, {
      method: "POST",
      token: f1Token,
      body: { productId: prod1Id, quantityOffered: 10 },
    });
    assert.equal(dupResp.status, 409);

    // 5. Buyer 2 cannot view or approve Buyer 1's responses (403)
    const b2View = await jsonReq(`/api/requirements/${req1Id}/responses`, { token: b2Token });
    assert.equal(b2View.status, 403);
    const b2Approve = await jsonReq(`/api/requirements/responses/${f1RespId}/approve`, {
      method: "POST",
      token: b2Token,
    });
    assert.equal(b2Approve.status, 403);

    // Buyer 1 sees response with NO phone/email leak
    const b1View = await jsonReq(`/api/requirements/${req1Id}/responses`, { token: b1Token });
    assert.equal(b1View.status, 200);
    assert.equal(b1View.data.responses.length, 1);
    assert(!JSON.stringify(b1View.data).includes(`97${rand}`), "Must not leak farmer mobile");

    // 6. Insufficient stock fails safely without approving or creating order
    // Temporarily reduce prod1 quantity to 5, try approve 20, expect 409 and response stays farmer_responded
    await Product.updateOne({ _id: prod1Id }, { $set: { quantity: 5 } });
    const lowStockApprove = await jsonReq(`/api/requirements/responses/${f1RespId}/approve`, {
      method: "POST",
      token: b1Token,
    });
    assert.equal(lowStockApprove.status, 409);
    const respStillPending = await RequirementResponse.findById(f1RespId);
    assert.equal(respStillPending.status, "farmer_responded");
    assert.equal(respStillPending.orderId, null);

    // Restore prod1 stock back to 50
    await Product.updateOne({ _id: prod1Id }, { $set: { quantity: 50, availability: "available" } });

    // 7. Double simultaneous approve creates ONLY ONE order & reduces stock 50 -> 30 & marks fulfilled
    const [app1, app2] = await Promise.all([
      jsonReq(`/api/requirements/responses/${f1RespId}/approve`, { method: "POST", token: b1Token }),
      jsonReq(`/api/requirements/responses/${f1RespId}/approve`, { method: "POST", token: b1Token }),
    ]);
    assert.deepEqual([app1.status, app2.status].sort(), [200, 409]);
    const appOk = app1.status === 200 ? app1.data : app2.data;
    const orderId = appOk.order.id;
    cleanup.orderIds.push(orderId);
    assert.equal(appOk.order.quantity, 20);
    assert.equal(appOk.order.totalAmount, 46000);
    assert.equal(appOk.requirement.status, "fulfilled");

    const updatedProd1 = await Product.findById(prod1Id);
    assert.equal(updatedProd1.quantity, 30, "Stock must decrease 50 -> 30");

    // Step 7B Collection Details work on the resulting requirement order
    const collProp = await jsonReq(`/api/orders/${orderId}/collection`, {
      method: "PUT",
      token: b1Token,
      body: {
        method: "buyer_pickup",
        scheduledAt: "2026-12-23T09:00:00.000Z",
        place: "Tenali Farm Gate",
      },
    });
    assert.equal(collProp.status, 200);
    const collConf = await jsonReq(`/api/orders/${orderId}/collection/confirm`, {
      method: "POST",
      token: f1Token,
    });
    assert.equal(collConf.status, 200);
    assert.equal(collConf.data.order.status, "collection_scheduled");

    // 8. Rejection flow + localized notifications (Buyer=hi on response, Farmer=te on approve/reject)
    const req2Res = await jsonReq("/api/requirements", {
      method: "POST",
      token: b1Token,
      body: {
        productName: `RejectTest_${rand}`,
        category: "grains",
        quantity: 10,
        unit: "quintal",
        location: "Hyderabad",
      },
    });
    assert.equal(req2Res.status, 201);
    const req2Id = req2Res.data.requirement.id;
    cleanup.reqIds.push(req2Id);

    const f1Resp2 = await jsonReq(`/api/requirements/${req2Id}/respond`, {
      method: "POST",
      token: f1Token,
      body: { productId: prod1Id, quantityOffered: 10 },
    });
    assert.equal(f1Resp2.status, 201);
    const f1Resp2Id = f1Resp2.data.response.id;

    const rejRes = await jsonReq(`/api/requirements/responses/${f1Resp2Id}/reject`, {
      method: "POST",
      token: b1Token,
    });
    assert.equal(rejRes.status, 200);
    assert.equal(rejRes.data.response.status, "buyer_rejected");

    // Verify notifications in DB by language + actor check
    const [buyerNotifs, farmerNotifs] = await Promise.all([
      Notification.find({ userId: b1.data.user.id }),
      Notification.find({ userId: f1.data.user.id }),
    ]);
    assert(buyerNotifs.some((n) => n.type === "requirement_response" && n.language === "hi"));
    assert(farmerNotifs.some((n) => n.type === "requirement_approved" && n.language === "te"));
    assert(farmerNotifs.some((n) => n.type === "requirement_rejected" && n.language === "te"));
    assert(!buyerNotifs.some((n) => n.type === "requirement_approved"));
    assert(!farmerNotifs.some((n) => n.type === "requirement_response"));

    // 9. Expire overdue requirements closes past expiresAt cleanly
    const expiredDoc = await BuyerRequirement.create({
      buyerId: b1.data.user.id,
      productName: `ExpiredReq_${rand}`,
      category: "grains",
      quantity: 5,
      unit: "quintal",
      location: "Hyderabad",
      status: "open",
      expiresAt: new Date(Date.now() - 60 * 60 * 1000),
    });
    cleanup.reqIds.push(expiredDoc._id);

    const closedCount = await expireOverdueRequirements(new Date());
    assert(closedCount >= 1);
    const reloadedExpired = await BuyerRequirement.findById(expiredDoc._id);
    assert.equal(reloadedExpired.status, "closed");

    console.log("PASS: Requirement create, match badge, duplicate guard, cross-user 403, insufficient stock, double-approve lock, 50->30 stock, order collection schedule, Telugu/Hindi notifications, and expiry cron all passed!");
  } finally {
    if (cleanup.orderIds.length) await Order.deleteMany({ _id: { $in: cleanup.orderIds } });
    if (cleanup.reqIds.length) {
      await RequirementResponse.deleteMany({ requirementId: { $in: cleanup.reqIds } });
      await BuyerRequirement.deleteMany({ _id: { $in: cleanup.reqIds } });
    }
    if (cleanup.productIds.length) await Product.deleteMany({ _id: { $in: cleanup.productIds } });
    if (cleanup.userIds.length) {
      await Notification.deleteMany({ userId: { $in: cleanup.userIds } });
      await User.deleteMany({ _id: { $in: cleanup.userIds } });
    }
    await mongoose.disconnect();
  }

  console.log("=== Step A Tests PASSED ===");
}

run().catch((err) => {
  console.error("Step A test failed:", err);
  process.exit(1);
});
