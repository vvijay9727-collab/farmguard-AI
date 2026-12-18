import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import sharp from "sharp";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");
const rootDir = path.resolve(backendDir, "..");

dotenv.config({ path: path.join(rootDir, ".env") });

import User, { ALLOWED_ROLES } from "../models/User.js";
import Farm from "../models/Farm.js";
import Crop from "../models/Crop.js";
import Product from "../models/Product.js";
import PurchaseRequest from "../models/PurchaseRequest.js";
import Order from "../models/Order.js";
import Message from "../models/Message.js";
import Notification from "../models/Notification.js";
import { ChatHistory } from "../models/ChatHistory.js";
import { validateJwtSecretConfig } from "../middleware/authMiddleware.js";
import { globalErrorHandler, sanitizeNoSqlInput } from "../middleware/securityMiddleware.js";

const BASE = `http://127.0.0.1:${process.env.PORT || 5000}`;

async function jsonReq(urlPath, { method = "GET", token, body, headers = {} } = {}) {
  const finalHeaders = { ...headers };
  if (body !== undefined && !(body instanceof FormData) && !finalHeaders["Content-Type"]) {
    finalHeaders["Content-Type"] = "application/json";
  }
  if (token) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: finalHeaders,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data, headers: res.headers };
}

async function run() {
  console.log("=== Step 14A E2E Scenarios + Security Audit ===");
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/farmguard_ai");

  const rand = String(Math.floor(10000000 + Math.random() * 89999999));
  const cleanup = {
    userIds: [],
    farmIds: [],
    cropIds: [],
    productIds: [],
    requestIds: [],
    orderIds: [],
    chatIds: [],
  };

  try {
    // ------------------------------------------------------------
    // SECURITY 1: Role enum, admin rejection, password hash, JWT & startup secret rules
    // ------------------------------------------------------------
    assert.deepStrictEqual([...ALLOWED_ROLES], ["farmer", "buyer"]);
    assert.deepStrictEqual([...User.schema.path("role").enumValues], ["farmer", "buyer"]);

    for (const forbiddenRole of ["admin", "superadmin", "moderator", "broker"]) {
      const rej = await jsonReq("/api/auth/register", {
        method: "POST",
        body: {
          name: "Bad Role User",
          mobile: `99${rand}`,
          password: "Password123",
          role: forbiddenRole,
          preferredLanguage: "en",
          location: "Guntur",
        },
      });
      assert.strictEqual(rej.status, 400, `Role "${forbiddenRole}" must be rejected (400)`);
    }

    // Check validateJwtSecretConfig refuses missing/default/weak production secrets
    const savedNodeEnv = process.env.NODE_ENV;
    const savedJwt = process.env.JWT_SECRET;
    try {
      process.env.NODE_ENV = "production";
      process.env.JWT_SECRET = "";
      assert.throws(() => validateJwtSecretConfig(), /missing/i);
      process.env.JWT_SECRET = "replace_with_a_long_random_secret_key";
      assert.throws(() => validateJwtSecretConfig(), /forbidden default/i);
      process.env.JWT_SECRET = "short_prod_key_16";
      assert.throws(() => validateJwtSecretConfig(), /at least 32 characters/i);
      process.env.JWT_SECRET = "this_is_a_valid_strong_production_secret_key_12345";
      assert.ok(validateJwtSecretConfig());
    } finally {
      process.env.NODE_ENV = savedNodeEnv;
      process.env.JWT_SECRET = savedJwt;
    }

    // Bad/expired JWT checks
    const noTok = await jsonReq("/api/auth/me");
    assert.strictEqual(noTok.status, 401);
    const badTok = await jsonReq("/api/auth/me", { token: "not.a.valid.jwt" });
    assert.strictEqual(badTok.status, 401);
    const expTok = jwt.sign(
      { userId: new mongoose.Types.ObjectId().toString(), role: "farmer" },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expRes = await jsonReq("/api/auth/me", { token: expTok });
    assert.strictEqual(expRes.status, 401);
    console.log("[PASS] Security 1: Strict two-role enum, startup strong-JWT validation, expired/invalid JWT errors.");

    // ------------------------------------------------------------
    // SECURITY 2: Strict CORS allow-list, NoSQL injection sanitization, prod error masking
    // ------------------------------------------------------------
    const corsEvil = await jsonReq("/api/health", {
      headers: { Origin: "https://evil-attacker.example" },
    });
    assert.strictEqual(corsEvil.status, 403, `Expected 403 on disallowed Origin, got ${corsEvil.status}`);
    assert(!JSON.stringify(corsEvil.data).includes("Error:"), "CORS error must not expose stack");

    // Unit + HTTP NoSQL injection test
    const reqSim = {
      body: { mobile: { $ne: "" }, $where: "1==1", nested: { "a.b": 1, __proto__: {}, safe: "ok" } },
      query: { search: { $gt: "" } },
      params: { id: "123" },
    };
    sanitizeNoSqlInput(reqSim, {}, () => {});
    assert.deepStrictEqual(reqSim.body, { mobile: {}, nested: { safe: "ok" } });
    assert.deepStrictEqual(reqSim.query, { search: {} });

    const nosqlLogin = await jsonReq("/api/auth/login", {
      method: "POST",
      body: { mobile: { $ne: "" }, password: { $gt: "" } },
    });
    assert.strictEqual(nosqlLogin.status, 400, "NoSQL injection on login must fail safely with 400");

    // Global error handler production mode hides internal details/stack
    const origEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    let errStatus = 0;
    let errBody = null;
    globalErrorHandler(
      new Error("Secret DB detail C:\\sensitive\\path"),
      {},
      {
        status(c) {
          errStatus = c;
          return this;
        },
        json(b) {
          errBody = b;
          return this;
        },
      },
      () => {}
    );
    process.env.NODE_ENV = origEnv;
    assert.strictEqual(errStatus, 500);
    assert.strictEqual(errBody.error, "Internal server error.");
    console.log("[PASS] Security 2: Strict CORS 403, NoSQL $-operator sanitization, and production stack-trace masking.");

    // ------------------------------------------------------------
    // SCENARIO A: Farmer registers in Telugu, adds Farm, Crop, lists 50q Paddy @ Rs 2300 w/ photo
    // ------------------------------------------------------------
    const f1Reg = await jsonReq("/api/auth/register", {
      method: "POST",
      body: {
        name: "Raju Farmer 14A",
        mobile: `90${rand}`,
        password: "Password123",
        role: "farmer",
        preferredLanguage: "te",
        location: "Tenali, Andhra Pradesh",
      },
    });
    assert.strictEqual(f1Reg.status, 201);
    const f1Token = f1Reg.data.token;
    const f1Id = f1Reg.data.user.id;
    cleanup.userIds.push(f1Id);
    assert(!JSON.stringify(f1Reg.data).includes("passwordHash"));

    const f1Default = await User.findById(f1Id);
    assert.strictEqual(f1Default.passwordHash, undefined, "passwordHash must default to select:false");
    const f1Db = await User.findById(f1Id).select("+passwordHash");
    assert(f1Db.passwordHash.startsWith("$2"), "Password must be bcrypt-hashed");

    const farmRes = await jsonReq("/api/farms", {
      method: "POST",
      token: f1Token,
      body: { farmName: "Green Valley Farm", location: "Tenali", area: 5, areaUnit: "acre" },
    });
    assert.strictEqual(farmRes.status, 201);
    const farmId = farmRes.data.farm.id;
    cleanup.farmIds.push(farmId);

    const cropRes = await jsonReq("/api/crops", {
      method: "POST",
      token: f1Token,
      body: {
        farmId,
        cropName: "Sona Masoori Paddy",
        variety: "BPT-5204",
        plantingDate: "2026-07-01",
        expectedHarvestDate: "2026-11-15",
        status: "harvested",
      },
    });
    assert.strictEqual(cropRes.status, 201);
    const cropId = cropRes.data.crop.id;
    cleanup.cropIds.push(cropId);

    const pngBuf = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 22, g: 101, b: 52 } },
    })
      .png()
      .toBuffer();

    const fd1 = new FormData();
    fd1.append("farmId", farmId);
    fd1.append("cropId", cropId);
    fd1.append("productName", "Tenali Paddy 14A");
    fd1.append("category", "grains");
    fd1.append("variety", "BPT-5204");
    fd1.append("quantity", "50");
    fd1.append("unit", "quintal");
    fd1.append("pricePerUnit", "2300");
    fd1.append("harvestDate", "2026-11-15");
    fd1.append("location", "Tenali");
    fd1.append("images", new Blob([pngBuf], { type: "image/png" }), "paddy14a.png");

    const p1Res = await jsonReq("/api/products", { method: "POST", token: f1Token, body: fd1 });
    assert.strictEqual(p1Res.status, 201);
    const p1Id = p1Res.data.product.id;
    cleanup.productIds.push(p1Id);
    assert.strictEqual(p1Res.data.product.quantity, 50);
    assert.strictEqual(p1Res.data.product.pricePerUnit, 2300);
    assert(p1Res.data.product.thumbnailUrl.endsWith("-thumb.webp"));

    // Upload security test: spoofed .exe disguised as .jpg must be rejected
    const badFd = new FormData();
    badFd.append("productName", "Malicious File Crop");
    badFd.append("category", "grains");
    badFd.append("quantity", "10");
    badFd.append("unit", "kg");
    badFd.append("pricePerUnit", "50");
    badFd.append("harvestDate", "2026-11-15");
    badFd.append("location", "Tenali");
    badFd.append("images", new Blob([Buffer.from("MZ\x90\x00FakeExe")], { type: "image/jpeg" }), "evil.jpg");
    const badUploadRes = await jsonReq("/api/products", { method: "POST", token: f1Token, body: badFd });
    assert.strictEqual(badUploadRes.status, 400, "Spoofed binary header must be rejected");
    console.log("[PASS] Scenario A + Upload Magic-Byte Defense verified.");

    // Second product for comparison
    const f2Reg = await jsonReq("/api/auth/register", {
      method: "POST",
      body: {
        name: "Gopi Farmer2 14A",
        mobile: `91${rand}`,
        password: "Password123",
        role: "farmer",
        preferredLanguage: "en",
        location: "Guntur",
      },
    });
    assert.strictEqual(f2Reg.status, 201);
    const f2Token = f2Reg.data.token;
    const f2Id = f2Reg.data.user.id;
    cleanup.userIds.push(f2Id);

    const p2Res = await jsonReq("/api/products", {
      method: "POST",
      token: f2Token,
      body: {
        productName: "Guntur Paddy Compare 14A",
        category: "grains",
        quantity: 30,
        unit: "quintal",
        pricePerUnit: 2450,
        harvestDate: "2026-11-20",
        location: "Guntur",
      },
    });
    assert.strictEqual(p2Res.status, 201);
    const p2Id = p2Res.data.product.id;
    cleanup.productIds.push(p2Id);

    // ------------------------------------------------------------
    // SCENARIO B: Buyer registers in Hindi, searches, filters, compares (zero phone/email leak)
    // ------------------------------------------------------------
    const b1Reg = await jsonReq("/api/auth/register", {
      method: "POST",
      body: {
        name: "Amit Buyer 14A",
        mobile: `92${rand}`,
        email: `buyer${rand}@example.com`,
        password: "Password123",
        role: "buyer",
        preferredLanguage: "hi",
        location: "Hyderabad",
        buyerType: "wholesaler",
      },
    });
    assert.strictEqual(b1Reg.status, 201);
    const b1Token = b1Reg.data.token;
    const b1Id = b1Reg.data.user.id;
    cleanup.userIds.push(b1Id);

    const searchRes = await jsonReq(
      `/api/marketplace/products?search=${encodeURIComponent("Tenali Paddy 14A")}&category=grains&minPrice=2000&maxPrice=2500&sort=lowestPrice`,
      { token: b1Token }
    );
    assert.strictEqual(searchRes.status, 200);
    assert(searchRes.data.products.some((p) => p.id === p1Id));
    assert(!JSON.stringify(searchRes.data).includes(`90${rand}`), "Marketplace list leaked farmer phone");

    const cmpRes = await jsonReq(`/api/marketplace/compare?ids=${p1Id},${p2Id}`, { token: b1Token });
    assert.strictEqual(cmpRes.status, 200);
    assert.strictEqual(cmpRes.data.products.length, 2);
    assert(!JSON.stringify(cmpRes.data).includes(`90${rand}`), "Compare response leaked farmer phone");
    console.log("[PASS] Scenario B: Buyer Hindi registration, marketplace search/filter/compare, zero privacy leak.");

    // ------------------------------------------------------------
    // SCENARIO C, D, E: Request -> Counter -> Counter -> Accept -> Order (50->40) -> Lifecycle -> Messaging/Consent -> Notifications
    // ------------------------------------------------------------
    const reqCreate = await jsonReq("/api/requests", {
      method: "POST",
      token: b1Token,
      body: { productId: p1Id, quantity: 10, proposedPrice: 2200, message: "Need 10 quintals" },
    });
    assert.strictEqual(reqCreate.status, 201);
    const reqId = reqCreate.data.request.id;
    cleanup.requestIds.push(reqId);

    const farmerCounter = await jsonReq(`/api/requests/${reqId}/counter`, {
      method: "POST",
      token: f1Token,
      body: { pricePerUnit: 2400, quantity: 10, message: "Rs 2400" },
    });
    assert.strictEqual(farmerCounter.status, 200);

    const buyerCounter = await jsonReq(`/api/requests/${reqId}/counter`, {
      method: "POST",
      token: b1Token,
      body: { pricePerUnit: 2350, quantity: 10, message: "Rs 2350 final" },
    });
    assert.strictEqual(buyerCounter.status, 200);

    const acceptRes = await jsonReq(`/api/requests/${reqId}/accept`, {
      method: "POST",
      token: f1Token,
    });
    assert.strictEqual(acceptRes.status, 200);
    const orderId = acceptRes.data.order.id;
    cleanup.orderIds.push(orderId);
    assert.strictEqual(acceptRes.data.order.agreedPricePerUnit, 2350);
    assert.strictEqual(acceptRes.data.order.totalAmount, 23500);

    const p1AfterAccept = await jsonReq(`/api/products/${p1Id}`, { token: f1Token });
    assert.strictEqual(p1AfterAccept.data.product.quantity, 40, "Stock must decrease 50 -> 40");

    // Collection propose & confirm -> collection_scheduled, then ready_for_pickup -> in_transit -> completed + payment
    const propRes = await jsonReq(`/api/orders/${orderId}/collection`, {
      method: "PUT",
      token: f1Token,
      body: { method: "buyer_pickup", scheduledAt: "2026-12-22T10:00:00.000Z", place: "Tenali Mandi" },
    });
    assert.strictEqual(propRes.status, 200);
    const confRes = await jsonReq(`/api/orders/${orderId}/collection/confirm`, {
      method: "POST",
      token: b1Token,
    });
    assert.strictEqual(confRes.status, 200);
    assert.strictEqual(confRes.data.order.status, "collection_scheduled");

    for (const nextStatus of ["ready_for_pickup", "in_transit", "completed"]) {
      const stRes = await jsonReq(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        token: f1Token,
        body: { status: nextStatus },
      });
      assert.strictEqual(stRes.status, 200, `Order transition to ${nextStatus} failed`);
    }
    const payRes = await jsonReq(`/api/orders/${orderId}/payment`, { method: "PATCH", token: f1Token });
    assert.strictEqual(payRes.status, 200);
    assert.strictEqual(payRes.data.order.paymentStatus, "marked_paid_by_farmer");

    // Scenario D: Messages & phone-number consent
    const msgRes = await jsonReq("/api/messages", {
      method: "POST",
      token: b1Token,
      body: { purchaseRequestId: reqId, content: "Pick up confirmed at 10am" },
    });
    assert.strictEqual(msgRes.status, 201);

    // Without consent, phone hidden
    const ordBeforeConsent = await jsonReq(`/api/orders/${orderId}`, { token: b1Token });
    assert(!JSON.stringify(ordBeforeConsent.data).includes(`90${rand}`), "Phone leaked before consent");

    const consentOn = await jsonReq(`/api/orders/${orderId}/contact-consent`, {
      method: "PATCH",
      token: f1Token,
      body: { sharePhone: true },
    });
    assert.strictEqual(consentOn.status, 200);
    const ordWithConsent = await jsonReq(`/api/orders/${orderId}`, { token: b1Token });
    assert.strictEqual(ordWithConsent.data.order.farmer.mobile, `90${rand}`, "Consented phone not visible");

    await jsonReq(`/api/orders/${orderId}/contact-consent`, {
      method: "PATCH",
      token: f1Token,
      body: { sharePhone: false },
    });
    const ordRevoked = await jsonReq(`/api/orders/${orderId}`, { token: b1Token });
    assert.strictEqual(ordRevoked.data.order.farmer.mobile, undefined, "Phone not hidden after revocation");

    // Scenario E: Localized Notifications (Farmer=te, Buyer=hi)
    const fNotifs = await jsonReq("/api/notifications", { token: f1Token });
    const bNotifs = await jsonReq("/api/notifications", { token: b1Token });
    assert(fNotifs.data.notifications.some((n) => n.language === "te"));
    assert(bNotifs.data.notifications.some((n) => n.language === "hi"));
    console.log("[PASS] Scenarios C, D, E: Negotiation/Order/Stock 50->40, Consent toggle, Telugu & Hindi notifications verified.");

    // ------------------------------------------------------------
    // SECURITY 3: 11 Cross-User Ownership & Role Isolation Attacks
    // ------------------------------------------------------------
    const b2Reg = await jsonReq("/api/auth/register", {
      method: "POST",
      body: {
        name: "Sita Buyer2 14A",
        mobile: `93${rand}`,
        password: "Password123",
        role: "buyer",
        preferredLanguage: "en",
        location: "Vijayawada",
      },
    });
    assert.strictEqual(b2Reg.status, 201);
    const b2Token = b2Reg.data.token;
    const b2Id = b2Reg.data.user.id;
    cleanup.userIds.push(b2Id);

    const f1FirstNotifId = fNotifs.data.notifications[0]?.id;
    assert(f1FirstNotifId, "Missing farmer notification ID for ownership check");

    // Seed an AI ChatHistory record owned by f1 so we can test cross-user AI conversation ID blocking without hitting live Gemini
    const convId = `conv14a-${rand}`;
    await ChatHistory.create([
      { userId: f1Id, conversationId: convId, role: "user", content: "Paddy tip?", language: "en" },
      { userId: f1Id, conversationId: convId, role: "assistant", content: "Water evenly.", language: "en" },
    ]);
    cleanup.chatIds.push(convId);

    const ownershipProbes = [
      ["1. Read other farmer farm", `/api/farms/${farmId}`, "GET", f2Token, [403, 404]],
      ["2. Edit other farmer farm", `/api/farms/${farmId}`, "PUT", f2Token, [403, 404]],
      ["3. Delete other farmer crop", `/api/crops/${cropId}`, "DELETE", f2Token, [403, 404]],
      ["4. Edit other farmer product", `/api/products/${p1Id}`, "PUT", f2Token, [403, 404]],
      ["5. Delete other farmer product", `/api/products/${p1Id}`, "DELETE", f2Token, [403, 404]],
      ["6. Read other buyer request", `/api/requests/${reqId}`, "GET", b2Token, [403, 404]],
      ["7. Cancel other buyer request", `/api/requests/${reqId}/cancel`, "POST", b2Token, [403, 404]],
      ["8. Read other user order", `/api/orders/${orderId}`, "GET", f2Token, [403, 404]],
      ["9. Read other user conversation", `/api/messages/conversation/${reqId}`, "GET", b2Token, [403, 404]],
      ["10. Mark other user notification read", `/api/notifications/${f1FirstNotifId}/read`, "PATCH", f2Token, [403, 404]],
      ["11. Read other user AI conversation", `/api/ai/conversations/${convId}`, "GET", b2Token, [403, 404]],
    ];

    for (const [label, url, method, tok, expected] of ownershipProbes) {
      const probeRes = await jsonReq(url, { method, token: tok, body: method === "PUT" ? { farmName: "Hacked" } : undefined });
      assert(expected.includes(probeRes.status), `${label} returned ${probeRes.status} instead of ${expected.join("/")}`);
    }

    // Role isolation: Buyer blocked from farmer routes, Farmer blocked from buyer marketplace
    const bOnFarmer = await jsonReq("/api/products", { token: b1Token });
    assert.strictEqual(bOnFarmer.status, 403);
    const fOnBuyer = await jsonReq("/api/marketplace/products", { token: f1Token });
    assert.strictEqual(fOnBuyer.status, 403);
    console.log("[PASS] Security 3: All 11 cross-user ownership probes & bidirectional role blocks returned 403/404.");
  } finally {
    // Thorough DB & upload cleanup
    if (cleanup.productIds.length) {
      const docs = await Product.find({ _id: { $in: cleanup.productIds } });
      for (const doc of docs) {
        for (const url of [...(doc.images || []), doc.imageUrl].filter(Boolean)) {
          const full = path.join(backendDir, url);
          if (fs.existsSync(full)) fs.unlinkSync(full);
          const thumb = full.replace(/\.(jpg|jpeg|png|webp)$/i, "-thumb.webp");
          if (fs.existsSync(thumb)) fs.unlinkSync(thumb);
        }
      }
      await Product.deleteMany({ _id: { $in: cleanup.productIds } });
    }
    if (cleanup.requestIds.length) {
      await Message.deleteMany({ purchaseRequestId: { $in: cleanup.requestIds } });
      await PurchaseRequest.deleteMany({ _id: { $in: cleanup.requestIds } });
    }
    if (cleanup.orderIds.length) {
      await Order.deleteMany({ _id: { $in: cleanup.orderIds } });
    }
    if (cleanup.cropIds.length) {
      await Crop.deleteMany({ _id: { $in: cleanup.cropIds } });
    }
    if (cleanup.farmIds.length) {
      await Farm.deleteMany({ _id: { $in: cleanup.farmIds } });
    }
    if (cleanup.chatIds.length) {
      await ChatHistory.deleteMany({ conversationId: { $in: cleanup.chatIds } });
    }
    if (cleanup.userIds.length) {
      await Notification.deleteMany({ userId: { $in: cleanup.userIds } });
      await User.deleteMany({ _id: { $in: cleanup.userIds } });
    }
    await mongoose.disconnect();
  }

  console.log("=== Step 14A E2E & Security Verification PASSED ===");
}

run().catch((err) => {
  console.error("Step 14A suite failed:", err);
  process.exit(1);
});
