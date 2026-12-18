import assert from "assert";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import dotenv from "dotenv";
import sharp from "sharp";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");
const rootDir = path.resolve(backendDir, "..");

dotenv.config({ path: path.join(rootDir, ".env") });

import User from "../models/User.js";
import Product from "../models/Product.js";
import Notification from "../models/Notification.js";
import SmsLog from "../models/SmsLog.js";
import { notify } from "../services/notificationService.js";
import {
  getSmsStatusInfo,
  handleSmsDeliveryWebhook,
  registerSmsProvider,
  sendSmsForNotification,
  unregisterSmsProvider,
} from "../services/sms/index.js";
import { getIvrStatus, getIvrProvider } from "../services/ivr/index.js";
import { rankOfflineFaqEntries } from "../../frontend/src/offline/faqMatcher.js";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:5000";

function makeResCollector() {
  const state = { statusCode: 200, body: null };
  return {
    state,
    status(code) {
      state.statusCode = code;
      return this;
    },
    json(payload) {
      state.body = payload;
      return this;
    },
  };
}

async function registerTempUser(role, suffix) {
  const mobile = role === "farmer" ? `91${suffix}` : `92${suffix}`;
  const res = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `Test ${role} 13B`,
      mobile,
      password: "Password123",
      role,
      preferredLanguage: "en",
      location: "Tenali",
    }),
  });
  const data = await res.json();
  assert.strictEqual(res.status, 201, `Register ${role} failed: ${JSON.stringify(data)}`);
  return { token: data.token, user: data.user };
}

async function run() {
  console.log("=== Step 13B Comprehensive Verification ===");

  // Connect MongoDB directly for service & model assertions
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/farmguard_ai");

  const suffix = String(Date.now()).slice(-8);
  const createdProductIds = [];
  const createdUserIds = [];
  const createdNotificationIds = [];
  const createdSmsLogIds = [];

  try {
    // ---------------------------------------------------------
    // 1. Offline FAQ dataset safety audit (zero chemicals/doses) & search tests
    // ---------------------------------------------------------
    const faqRaw = fs.readFileSync(
      path.join(rootDir, "frontend/src/data/offlineFaq.json"),
      "utf8"
    );
    const faqEntries = JSON.parse(faqRaw);
    assert(faqEntries.length >= 90, `Expected >= 90 FAQ entries, got ${faqEntries.length}`);

    const byLang = { en: [], te: [], hi: [] };
    for (const item of faqEntries) {
      assert(item.id && item.topicId && item.category && item.question && item.answer, "Incomplete FAQ entry");
      assert(["en", "te", "hi"].includes(item.language), `Invalid language ${item.language}`);
      byLang[item.language].push(item);
    }
    assert(byLang.en.length >= 30, "Need >=30 English FAQ entries");
    assert.strictEqual(byLang.en.length, byLang.te.length, "EN/TE topic count mismatch");
    assert.strictEqual(byLang.en.length, byLang.hi.length, "EN/HI topic count mismatch");

    // Chemical / dosage prohibition scan across ALL entries
    const forbiddenRegex =
      /\b(chlorpyrifos|imidacloprid|glyphosate|mancozeb|carbendazim|monocrotophos|paraquat|endosulfan|malathion|cypermethrin|fipronil|thiamethoxam|acetamiprid|profenofos|bavistin|roundup)\b|\b\d+\s*(ml\/l|g\/l|gm\/l|kg\/acre|ppm|ml\s+per\s+litre)\b/i;

    for (const item of faqEntries) {
      const combined = `${item.question} ${item.answer} ${item.safetyNote || ""}`;
      const match = combined.match(forbiddenRegex);
      assert.strictEqual(
        match,
        null,
        `Forbidden chemical or dosage found in ${item.id}: ${match?.[0]}`
      );
    }
    console.log(`[PASS] FAQ Safety Audit: ${faqEntries.length} entries (${byLang.en.length} topics x 3 langs), 0 pesticide chemicals/dosages.`);

    // Offline FAQ search queries (5 real farming queries + 1 no-match per language)
    const testCases = {
      en: [
        { q: "yellow leaves", expectTopic: "faq-01" },
        { q: "worms eating leaves caterpillars", expectTopic: "faq-02" },
        { q: "aphids whiteflies sucking insects", expectTopic: "faq-03" },
        { q: "plants wilting wet soil", expectTopic: "faq-04" },
        { q: "brown spots on leaves", expectTopic: "faq-05" },
        { q: "quantum computer bitcoin spacecraft", expectNone: true },
      ],
      te: [
        { q: "ఆకులు పసుపు రంగులోకి మారుతున్నాయి", expectTopic: "faq-01" },
        { q: "గొంగళి పురుగులు ఆకులు తింటున్నాయి", expectTopic: "faq-02" },
        { q: "తెల్లదోమ పేనుబంక రసం పీల్చే పురుగులు", expectTopic: "faq-03" },
        { q: "నేల తడిగా ఉన్నా మొక్కలు వాడిపోతున్నాయి", expectTopic: "faq-04" },
        { q: "ఆకులపై గోధుమ నల్ల మచ్చలు", expectTopic: "faq-05" },
        { q: "కంప్యూటర్ ప్రోగ్రామింగ్ విమానం టికెట్", expectNone: true },
      ],
      hi: [
        { q: "फसल की पत्तियाँ पीली हो रही हैं", expectTopic: "faq-01" },
        { q: "सुंडी कीड़े पत्तियाँ खा रहे हैं", expectTopic: "faq-02" },
        { q: "माहू सफेद मक्खी रस चूसने वाले कीड़े", expectTopic: "faq-03" },
        { q: "मिट्टी गीली पौधे मुरझा रहे हैं", expectTopic: "faq-04" },
        { q: "पत्तियों पर भूरे काले धब्बे", expectTopic: "faq-05" },
        { q: "हवाई जहाज क्रिकेट स्कोर कंप्यूटर", expectNone: true },
      ],
    };

    for (const [lang, cases] of Object.entries(testCases)) {
      for (const tc of cases) {
        const res = rankOfflineFaqEntries(byLang[lang], tc.q, 3);
        if (tc.expectNone) {
          assert.strictEqual(res.length, 0, `[${lang}] Expected 0 matches for "${tc.q}", got ${res.length}`);
        } else {
          assert(res.length > 0 && res.length <= 3, `[${lang}] Expected 1..3 matches for "${tc.q}"`);
          assert(
            res.some((r) => r.topicId === tc.expectTopic),
            `[${lang}] Expected topic ${tc.expectTopic} for "${tc.q}", got ${res.map((r) => r.topicId)}`
          );
        }
      }
    }
    console.log("[PASS] Offline FAQ Search: 5/5 topic matches + 1/1 honest no-match passed in EN, TE, and HI.");

    // ---------------------------------------------------------
    // 2. IVR Placeholder & Architecture Docs Verification
    // ---------------------------------------------------------
    const ivrStatus = getIvrStatus();
    assert.strictEqual(ivrStatus.ivrProvider, "none");
    assert.strictEqual(ivrStatus.ivrConfigured, false);
    const ivrRes = await getIvrProvider().startOutboundCall("+919000000000", "test");
    assert.strictEqual(ivrRes.status, "not_configured");
    assert(
      fs.existsSync(path.join(rootDir, "docs/FEATURE_PHONE_ARCHITECTURE.md")),
      "Missing FEATURE_PHONE_ARCHITECTURE.md"
    );
    assert(fs.existsSync(path.join(rootDir, "FAQ_REVIEW.md")), "Missing FAQ_REVIEW.md");
    console.log("[PASS] IVR skeleton returns 'not_configured' cleanly; FEATURE_PHONE_ARCHITECTURE.md & FAQ_REVIEW.md present.");

    // ---------------------------------------------------------
    // 3. Backend Low-Data Features: lowDataMode, sharp thumbnails, Cache-Control, compression, lite=true
    // ---------------------------------------------------------
    const farmer = await registerTempUser("farmer", suffix);
    const buyer = await registerTempUser("buyer", suffix);
    createdUserIds.push(farmer.user.id, buyer.user.id);

    // Profile lowDataMode toggle
    const prefRes = await fetch(`${BASE_URL}/api/auth/update-profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${farmer.token}`,
      },
      body: JSON.stringify({ lowDataMode: true }),
    });
    const prefData = await prefRes.json();
    assert.strictEqual(prefRes.status, 200);
    assert.strictEqual(prefData.user.lowDataMode, true, "lowDataMode did not persist on profile update");

    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${farmer.token}` },
    });
    const meData = await meRes.json();
    assert.strictEqual(meData.user.lowDataMode, true, "lowDataMode did not persist on /me");

    // Upload real PNG photo to create product & check sharp WebP thumbnail + Cache-Control
    const pngBuf = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 3,
        background: { r: 34, g: 139, b: 34 },
      },
    })
      .png()
      .toBuffer();

    const fd = new FormData();
    fd.append("productName", "Step13B Verification Paddy");
    fd.append("category", "grains");
    fd.append("quantity", "25");
    fd.append("unit", "quintal");
    fd.append("pricePerUnit", "2250");
    fd.append("harvestDate", new Date().toISOString().slice(0, 10));
    fd.append("location", "Tenali");
    fd.append("description", "Long clean organic paddy batch stored dry in sacks for direct buyer collection.");
    fd.append("images", new Blob([pngBuf], { type: "image/png" }), "test-paddy.png");

    const prodCreateRes = await fetch(`${BASE_URL}/api/products`, {
      method: "POST",
      headers: { Authorization: `Bearer ${farmer.token}` },
      body: fd,
    });
    const prodCreateData = await prodCreateRes.json();
    assert.strictEqual(prodCreateRes.status, 201, `Product create failed: ${JSON.stringify(prodCreateData)}`);
    const createdProduct = prodCreateData.product;
    createdProductIds.push(createdProduct._id);

    // Confirm farmer's GET /api/products and lite mode succeed (no ReferenceError)
    const myProdRes = await fetch(`${BASE_URL}/api/products?lite=true`, {
      headers: { Authorization: `Bearer ${farmer.token}` },
    });
    const myProdData = await myProdRes.json();
    assert.strictEqual(myProdRes.status, 200, `GET /api/products failed: ${JSON.stringify(myProdData)}`);
    assert(myProdData.summary && myProdData.summary.totalCount >= 1, "Expected summary.totalCount >= 1");

    assert(createdProduct.imageUrl?.startsWith("/uploads/"), "Missing imageUrl");
    assert(createdProduct.thumbnailUrl?.endsWith("-thumb.webp"), `Expected -thumb.webp thumbnailUrl, got ${createdProduct.thumbnailUrl}`);

    // Verify thumbnail file width === 320 and WebP fetch headers (Cache-Control)
    const thumbDiskPath = path.join(backendDir, createdProduct.thumbnailUrl);
    assert(fs.existsSync(thumbDiskPath), "Thumbnail file was not created on disk");
    const thumbMeta = await sharp(thumbDiskPath).metadata();
    assert.strictEqual(thumbMeta.width, 320, `Expected 320px thumbnail, got ${thumbMeta.width}`);
    assert.strictEqual(thumbMeta.format, "webp");

    const imgFetch = await fetch(`${BASE_URL}${createdProduct.thumbnailUrl}`);
    assert.strictEqual(imgFetch.status, 200);
    const cacheHdr = imgFetch.headers.get("cache-control") || "";
    assert(cacheHdr.includes("max-age=604800"), `Expected Cache-Control max-age=604800, got "${cacheHdr}"`);

    // Verify gzip compression + normal vs lite marketplace payload size
    const normalRes = await fetch(`${BASE_URL}/api/marketplace/products?limit=12`, {
      headers: {
        Authorization: `Bearer ${buyer.token}`,
        "Accept-Encoding": "gzip",
      },
    });
    assert.strictEqual(normalRes.status, 200);
    const normalEncoding = normalRes.headers.get("content-encoding");
    const normalText = await normalRes.text();

    const liteRes = await fetch(
      `${BASE_URL}/api/marketplace/products?limit=6&lite=true&fields=productName,pricePerUnit,unit,quantity,location,thumbnailUrl`,
      {
        headers: {
          Authorization: `Bearer ${buyer.token}`,
          "Accept-Encoding": "gzip",
        },
      }
    );
    assert.strictEqual(liteRes.status, 200);
    const liteJson = await liteRes.json();
    const liteText = JSON.stringify(liteJson);
    const liteItem = liteJson.products.find((p) => p._id === createdProduct._id);
    assert(liteItem, "Created product not found in lite marketplace list");
    assert.strictEqual(liteItem.qualityGrade, undefined, "Lite response leaked unrequested field qualityGrade");
    assert(liteItem.thumbnailUrl.endsWith("-thumb.webp"), "Lite listing missing thumbnailUrl");

    console.log(
      `[PASS] Low-Data Backend: lowDataMode persisted, sharp 320px WebP thumbnail generated, Cache-Control="${cacheHdr}", content-encoding="${normalEncoding}", JSON size normal(limit=12)=${Buffer.byteLength(normalText)}B vs lite(limit=6)=${Buffer.byteLength(liteText)}B.`
    );

    // ---------------------------------------------------------
    // 4. Mocked SMS Provider Failure + Callback-Only "delivered" Proof
    // ---------------------------------------------------------
    const farmerDoc = await User.findById(farmer.user.id);
    farmerDoc.smsNotifications = true;
    await farmerDoc.save();

    const prevProvider = process.env.SMS_PROVIDER;
    const prevWebhookSecret = process.env.SMS_WEBHOOK_SECRET;

    // 4a. Mock failing provider: send() throws; main notify() must succeed cleanly & log "failed"
    registerSmsProvider("mock_fail", {
      name: "mock_fail",
      isConfigured: () => true,
      async send() {
        throw new Error("Simulated SMS gateway outage");
      },
      verifyWebhookSignature: () => false,
      parseDeliveryCallback: () => null,
    });
    process.env.SMS_PROVIDER = "mock_fail";

    const notifResult = await notify(farmerDoc._id, "new_purchase_request", {
      productName: "Step13B Paddy",
      quantity: 10,
      unit: "quintal",
      price: 2250,
    });
    assert(notifResult && notifResult._id, "Main notify() failed when SMS provider threw!");
    createdNotificationIds.push(notifResult._id);

    const failLog = await SmsLog.findOne({ notificationId: notifResult._id });
    assert(failLog, "Expected SmsLog entry for failed SMS send");
    createdSmsLogIds.push(failLog._id);
    assert.strictEqual(failLog.status, "failed", `Expected status="failed", got "${failLog.status}"`);
    assert(failLog.error.includes("Simulated SMS gateway outage"));
    console.log("[PASS] Mocked SMS Failure: main notify() succeeded cleanly; SmsLog status='failed' logged without throwing.");

    // 4b. Mock optimistic provider returning "delivered" directly from send():
    //     sendSmsForNotification MUST downgrade to "sent"; ONLY webhook sets "delivered".
    const providerMsgId = `mock-msg-${suffix}`;
    registerSmsProvider("mock_gateway", {
      name: "mock_gateway",
      isConfigured: () => true,
      async send() {
        return {
          status: "delivered", // deliberately try to jump to delivered on send!
          provider: "mock_gateway",
          providerMessageId: providerMsgId,
        };
      },
      verifyWebhookSignature: () => false,
      parseDeliveryCallback(body) {
        return {
          providerMessageId: body?.sid,
          status: body?.status,
          error: body?.error || null,
        };
      },
    });
    process.env.SMS_PROVIDER = "mock_gateway";
    process.env.SMS_WEBHOOK_SECRET = "test-secret-13b";

    const sentLog = await sendSmsForNotification({
      user: farmerDoc,
      notificationId: notifResult._id,
      type: "farmer_accepted_request",
      text: "Your order is confirmed.",
    });
    assert(sentLog, "Expected SmsLog for mock_gateway");
    createdSmsLogIds.push(sentLog._id);
    assert.strictEqual(
      sentLog.status,
      "sent",
      `send() must NEVER set "delivered"; expected "sent", got "${sentLog.status}"`
    );

    // Bad webhook secret rejected (401)
    const badRes = makeResCollector();
    await handleSmsDeliveryWebhook(
      {
        headers: { "x-sms-webhook-secret": "wrong-secret" },
        body: { sid: providerMsgId, status: "delivered" },
      },
      badRes
    );
    assert.strictEqual(badRes.state.statusCode, 401, "Expected 401 on invalid webhook secret");

    // Valid webhook secret marks delivered (200)
    const goodRes = makeResCollector();
    await handleSmsDeliveryWebhook(
      {
        headers: { "x-sms-webhook-secret": "test-secret-13b" },
        body: { sid: providerMsgId, status: "delivered" },
      },
      goodRes
    );
    assert.strictEqual(goodRes.state.statusCode, 200, "Expected 200 on valid delivery webhook");
    const refreshedLog = await SmsLog.findById(sentLog._id);
    assert.strictEqual(refreshedLog.status, "delivered", "Delivery webhook did not update status to delivered");

    // Restore env & unregister mocks
    if (prevProvider === undefined) delete process.env.SMS_PROVIDER;
    else process.env.SMS_PROVIDER = prevProvider;
    if (prevWebhookSecret === undefined) delete process.env.SMS_WEBHOOK_SECRET;
    else process.env.SMS_WEBHOOK_SECRET = prevWebhookSecret;
    unregisterSmsProvider("mock_fail");
    unregisterSmsProvider("mock_gateway");
    assert.strictEqual(getSmsStatusInfo().smsConfigured, false);
    console.log("[PASS] SMS Delivery Guarantee: send() cannot mark 'delivered' (clamped to 'sent'); only signed delivery callback transitions SmsLog to 'delivered'.");
  } finally {
    // Cleanup temporary test product/files/users/logs/notifications
    for (const pid of createdProductIds) {
      const p = await Product.findById(pid);
      if (p) {
        for (const u of [...(p.images || []), p.imageUrl, p.thumbnailUrl].filter(Boolean)) {
          const full = path.join(backendDir, u);
          if (fs.existsSync(full)) fs.unlinkSync(full);
          const thumb = full.replace(/\.(jpg|jpeg|png|webp)$/i, "-thumb.webp");
          if (fs.existsSync(thumb)) fs.unlinkSync(thumb);
        }
        await Product.deleteOne({ _id: pid });
      }
    }
    if (createdSmsLogIds.length) {
      await SmsLog.deleteMany({ _id: { $in: createdSmsLogIds } });
    }
    if (createdNotificationIds.length) {
      await Notification.deleteMany({ _id: { $in: createdNotificationIds } });
    }
    if (createdUserIds.length) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    await mongoose.disconnect();
  }

  console.log("=== All Step 13B Tests PASSED ===");
}

run().catch((err) => {
  console.error("Step 13B test failed:", err);
  process.exit(1);
});
