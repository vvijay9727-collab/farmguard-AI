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
import PurchaseRequest from "../models/PurchaseRequest.js";
import Order from "../models/Order.js";
import Notification from "../models/Notification.js";
import VoiceSession from "../models/VoiceSession.js";
import VoiceCallLog from "../models/VoiceCallLog.js";
import VoiceWebhookEvent from "../models/VoiceWebhookEvent.js";

const BASE = `http://127.0.0.1:${process.env.PORT || 5000}`;

async function jsonReq(urlPath, { method = "GET", token, body, headers = {} } = {}) {
  const finalHeaders = { ...headers };
  if (body !== undefined) finalHeaders["Content-Type"] = "application/json";
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: finalHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function getWebhookSecret() {
  return (process.env.VOICE_WEBHOOK_SECRET || "").trim();
}

async function callStep({ callId, callerNumber, digits = "", step = "0", isStart = false, secret }) {
  return jsonReq("/api/voice/webhook", {
    method: "POST",
    headers: {
      "x-voice-webhook-secret": secret !== undefined ? secret : getWebhookSecret(),
    },
    body: { callId, callerNumber, digits, step, isStart },
  });
}

async function run() {
  console.log("=== Step B: Telephone Assistant (Mock Mode) Tests ===");
  if (!getWebhookSecret()) {
    process.env.VOICE_WEBHOOK_SECRET = "test_voice_webhook_secret_step_b";
  }

  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/farmguard_ai");

  const rand = String(Math.floor(10000000 + Math.random() * 89999999));
  const f1Mobile = `95${rand}`;
  const f2Mobile = `96${rand}`;
  const b1Mobile = `97${rand}`;

  const cleanup = {
    userIds: [],
    callIds: [],
    productIds: [],
    reqIds: [],
    orderIds: [],
  };

  try {
    // Register Farmer 1 (Telugu), Farmer 2 (Hindi), Buyer 1 (Hindi)
    const [f1, f2, b1] = await Promise.all([
      jsonReq("/api/auth/register", {
        method: "POST",
        body: {
          name: "Voice Farmer One",
          mobile: f1Mobile,
          password: "Password123",
          role: "farmer",
          preferredLanguage: "te",
          location: "Tenali",
        },
      }),
      jsonReq("/api/auth/register", {
        method: "POST",
        body: {
          name: "Voice Farmer Two",
          mobile: f2Mobile,
          password: "Password123",
          role: "farmer",
          preferredLanguage: "hi",
          location: "Warangal",
        },
      }),
      jsonReq("/api/auth/register", {
        method: "POST",
        body: {
          name: "Voice Buyer One",
          mobile: b1Mobile,
          password: "Password123",
          role: "buyer",
          preferredLanguage: "hi",
          location: "Hyderabad",
        },
      }),
    ]);
    assert.equal(f1.status, 201);
    assert.equal(f2.status, 201);
    assert.equal(b1.status, 201);
    cleanup.userIds.push(f1.data.user.id, f2.data.user.id, b1.data.user.id);

    const f1Token = f1.data.token;
    const f2Token = f2.data.token;
    const b1Token = b1.data.token;

    // 1. Farmer sets 4-digit Phone PIN -> hashed in DB, NEVER returned in response
    const badPin = await jsonReq("/api/auth/phone-pin", {
      method: "POST",
      token: f1Token,
      body: { pin: "12ab" },
    });
    assert.equal(badPin.status, 400);

    const buyerPinAttempt = await jsonReq("/api/auth/phone-pin", {
      method: "POST",
      token: b1Token,
      body: { pin: "4829" },
    });
    assert.equal(buyerPinAttempt.status, 403);

    const setPin1 = await jsonReq("/api/auth/phone-pin", {
      method: "POST",
      token: f1Token,
      body: { pin: "4829" },
    });
    assert.equal(setPin1.status, 200);
    assert.equal(setPin1.data.user.hasPhonePin, true);
    assert(!JSON.stringify(setPin1.data).includes("4829"));
    assert(!JSON.stringify(setPin1.data).includes("phonePinHash"));

    const setPin2 = await jsonReq("/api/auth/phone-pin", {
      method: "POST",
      token: f2Token,
      body: { pin: "7391" },
    });
    assert.equal(setPin2.status, 200);

    const f1Db = await User.findById(f1.data.user.id).select("+phonePinHash");
    assert(f1Db.phonePinHash.startsWith("$2"), "Phone PIN must be bcrypt hashed");
    assert.equal(f1Db.phoneNormalized, `+91${f1Mobile}`);

    // 1b. Check public voice config + dev simulator endpoint (farmer-only, simulator:true)
    const vCfg = await jsonReq("/api/voice/config", { token: f1Token });
    assert.equal(vCfg.status, 200);
    assert.equal(vCfg.data.voiceMode, "mock");
    assert.equal(vCfg.data.voiceConfigured, false);
    assert.equal(vCfg.data.voiceNumber, null);
    assert.equal(vCfg.data.simulatorEnabled, true);

    const buyerSimBlock = await jsonReq("/api/voice/simulator", {
      method: "POST",
      token: b1Token,
      body: { callId: `bsim-${rand}`, step: "0", isStart: true },
    });
    assert.equal(buyerSimBlock.status, 403);

    const simCallId = `simui-${rand}`;
    cleanup.callIds.push(simCallId);
    const simStep0 = await jsonReq("/api/voice/simulator", {
      method: "POST",
      token: f1Token,
      body: { callId: simCallId, step: "0", isStart: true, digits: "" },
    });
    assert.equal(simStep0.status, 200);
    assert.equal(simStep0.data.simulator, true);
    assert.equal(simStep0.data.state, "GREETING_LANG");

    // 2. Reject invalid webhook secret cleanly
    const badSec = await callStep({
      callId: `badsec-${rand}`,
      callerNumber: f1Mobile,
      step: "0",
      isStart: true,
      secret: "wrong-secret",
    });
    assert.equal(badSec.status, 401);

    // 3. Unknown caller and Buyer caller politely rejected
    const unkCallId = `unk-${rand}`;
    const buyCallId = `buy-${rand}`;
    cleanup.callIds.push(unkCallId, buyCallId);

    const unkRes = await callStep({
      callId: unkCallId,
      callerNumber: `+9199999${rand.slice(0, 5)}`,
      step: "0",
      isStart: true,
    });
    assert.equal(unkRes.status, 200);
    assert.equal(unkRes.data.action, "hangup");

    const buyRes = await callStep({
      callId: buyCallId,
      callerNumber: b1Mobile,
      step: "0",
      isStart: true,
    });
    assert.equal(buyRes.status, 200);
    assert.equal(buyRes.data.action, "hangup");

    // 4. Full SELL flow on Farmer 1 call + AGMARK unverified + duplicate webhook dedup
    const sellCallId = `sell-${rand}`;
    cleanup.callIds.push(sellCallId);

    let s = 0;
    const g0 = await callStep({ callId: sellCallId, callerNumber: `+91 ${f1Mobile}`, step: String(s++), isStart: true });
    assert.equal(g0.data.state, "GREETING_LANG");
    assert(g0.data.promptText.includes("రికార్డ్ చేయబడదు"), "Greeting must include non-recording notice in Telugu");

    // Pick English (2) -> asks PIN
    const g1 = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "2" });
    assert.equal(g1.data.state, "AUTH_PIN");

    // Enter PIN -> Main Menu
    const g2 = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "4829#" });
    assert.equal(g2.data.state, "MAIN_MENU");

    // Sell flow: 1 -> 1 (Paddy) -> 50# -> 2 (quintal) -> 2300# -> 1 (Tenali) -> 1 (Grade A) -> 1 (AGMARK) -> 778899# -> 1 (Confirm)
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "50#" });
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "2" });
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "2300#" });
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    const agStep = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "778899#" });
    assert.equal(agStep.data.state, "SELL_CONFIRM");
    assert(agStep.data.promptText.includes("not verified"), "AGMARK must be stated as not verified");

    const confirmStepNum = String(s++);
    const sellDone = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: confirmStepNum, digits: "1" });
    assert.equal(sellDone.status, 200);
    assert.equal(sellDone.data.state, "MAIN_MENU");

    // Duplicate confirm webhook -> returns deduplicated:true and does NOT create 2 products!
    const dupConfirm = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: confirmStepNum, digits: "1" });
    assert.equal(dupConfirm.status, 200);
    assert.equal(dupConfirm.data.deduplicated, true);

    const farmerProducts = await jsonReq("/api/products", { token: f1Token });
    assert.equal(farmerProducts.data.products.length, 1, "Duplicate webhook must not create 2nd product");
    const createdProd = farmerProducts.data.products[0];
    cleanup.productIds.push(createdProd.id);
    assert.equal(createdProd.source, "voice_call");
    assert.equal(createdProd.agmarkNumber, "778899");
    assert.equal(createdProd.agmarkStatus, "not_verified");

    // Visible on Buyer Marketplace with voice_call badge metadata!
    const mkt = await jsonReq(`/api/marketplace/products?search=${encodeURIComponent("Paddy")}`, { token: b1Token });
    const mktHit = mkt.data.products.find((p) => p.id === createdProd.id);
    assert(mktHit, "Voice-created product must appear on buyer marketplace");
    assert.equal(mktHit.source, "voice_call");
    assert.equal(mktHit.agmarkStatus, "not_verified");

    // 5. Buyer posts matching Requirement -> Farmer uses WANTED LIST (2) on call -> Buyer notified, NOT auto-approved
    const reqRes = await jsonReq("/api/requirements", {
      method: "POST",
      token: b1Token,
      body: {
        productName: `VoicePaddyReq_${rand}`,
        category: "grains",
        quantity: 10,
        unit: "quintal",
        maxPricePerUnit: 2500,
        location: "Hyderabad",
      },
    });
    assert.equal(reqRes.status, 201);
    const reqId = reqRes.data.requirement.id;
    cleanup.reqIds.push(reqId);

    const wMenu = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "2" });
    assert.equal(wMenu.data.state, "WANTED_BROWSE");
    assert(wMenu.data.promptText.includes(`VoicePaddyReq_${rand}`));

    const wPick = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    assert.equal(wPick.data.state, "WANTED_PICK_PRODUCT");
    const wQty = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    assert.equal(wQty.data.state, "WANTED_QTY");
    const wConf = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "#" }); // default to 10
    assert.equal(wConf.data.state, "WANTED_CONFIRM");
    const wDone = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    assert.equal(wDone.data.state, "MAIN_MENU");
    assert(wDone.data.promptText.includes("buyer must approve"), "Must state buyer must approve");

    // Buyer sees response (source=voice_call) and notification in Hindi
    const respList = await jsonReq(`/api/requirements/${reqId}/responses`, { token: b1Token });
    assert.equal(respList.data.responses.length, 1);
    const respObj = respList.data.responses[0];
    assert.equal(respObj.source, "voice_call");
    assert.equal(respObj.status, "farmer_responded");

    const buyerNotifs = await Notification.find({ userId: b1.data.user.id, type: "requirement_response" });
    assert.equal(buyerNotifs.length, 1);
    assert.equal(buyerNotifs[0].language, "hi");

    // 6. Buyer approves response -> Order created -> Farmer sets TRANSPORT (4) on call!
    const approveRes = await jsonReq(`/api/requirements/responses/${respObj.id}/approve`, {
      method: "POST",
      token: b1Token,
    });
    assert.equal(approveRes.status, 200);
    const orderId = approveRes.data.order.id;
    cleanup.orderIds.push(orderId);

    // Farmer checks SUMMARY (3) first
    const sumRes = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "3" });
    assert.equal(sumRes.data.state, "SUMMARY_BROWSE");
    assert(sumRes.data.promptText.includes("Paddy"), "Summary reads farmer's own data");
    await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "0" }); // back to MAIN_MENU

    // Farmer enters TRANSPORT (4) -> 2 (farmer_delivery) -> 2512# -> 1 (confirm)
    const trMenu = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "4" });
    assert.equal(trMenu.data.state, "TRANSPORT_BROWSE");
    const trDate = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "2" });
    assert.equal(trDate.data.state, "TRANSPORT_DELIVERY_DATE");
    const trConf = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "2512#" });
    assert.equal(trConf.data.state, "TRANSPORT_CONFIRM");
    const trDone = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "1" });
    assert.equal(trDone.data.state, "MAIN_MENU");

    // Buyer sees farmer_delivery on Order and never marked completed/delivered!
    const orderView = await jsonReq(`/api/orders/${orderId}`, { token: b1Token });
    assert.equal(orderView.data.order.collectionDetails.method, "farmer_delivery");
    assert.equal(orderView.data.order.collectionDetails.proposedBy, "farmer");
    assert.equal(orderView.data.order.status, "accepted");

    // Support (0) fallback when SUPPORT_PHONE is unset -> stays safe
    const supRes = await callStep({ callId: sellCallId, callerNumber: f1Mobile, step: String(s++), digits: "0" });
    assert.equal(supRes.status, 200);

    // 7. Two farmers calling concurrently NEVER mix data + Farmer 2 cannot see Farmer 1's data
    const c1 = `conc1-${rand}`;
    const c2 = `conc2-${rand}`;
    cleanup.callIds.push(c1, c2);

    const [start1, start2] = await Promise.all([
      callStep({ callId: c1, callerNumber: f1Mobile, step: "0", isStart: true }),
      callStep({ callId: c2, callerNumber: f2Mobile, step: "0", isStart: true }),
    ]);
    assert.equal(start1.data.state, "GREETING_LANG");
    assert.equal(start2.data.state, "GREETING_LANG");

    await Promise.all([
      callStep({ callId: c1, callerNumber: f1Mobile, step: "1", digits: "2" }),
      callStep({ callId: c2, callerNumber: f2Mobile, step: "1", digits: "2" }),
    ]);
    await Promise.all([
      callStep({ callId: c1, callerNumber: f1Mobile, step: "2", digits: "4829#" }),
      callStep({ callId: c2, callerNumber: f2Mobile, step: "2", digits: "7391#" }),
    ]);

    const [sum1, sum2] = await Promise.all([
      callStep({ callId: c1, callerNumber: f1Mobile, step: "3", digits: "3" }),
      callStep({ callId: c2, callerNumber: f2Mobile, step: "3", digits: "3" }),
    ]);
    assert(sum1.data.promptText.includes("1 listed products"), "Farmer 1 has 1 product");
    assert(sum2.data.promptText.includes("0 listed products"), "Farmer 2 has 0 products & never sees Farmer 1");

    // 8. Interrupted call does NOT save incomplete draft; status callback marks outcome = "dropped"
    const dropCallId = `drop-${rand}`;
    cleanup.callIds.push(dropCallId);
    await callStep({ callId: dropCallId, callerNumber: f2Mobile, step: "0", isStart: true });
    await callStep({ callId: dropCallId, callerNumber: f2Mobile, step: "1", digits: "2" });
    await callStep({ callId: dropCallId, callerNumber: f2Mobile, step: "2", digits: "7391#" });
    await callStep({ callId: dropCallId, callerNumber: f2Mobile, step: "3", digits: "1" }); // SELL
    await callStep({ callId: dropCallId, callerNumber: f2Mobile, step: "4", digits: "3" }); // Maize (unconfirmed!)

    const statusCb = await jsonReq("/api/voice/status", {
      method: "POST",
      headers: { "x-voice-webhook-secret": getWebhookSecret() },
      body: { callId: dropCallId, callStatus: "completed", duration: 22 },
    });
    assert.equal(statusCb.status, 200);
    const f2Products = await Product.find({ farmerId: f2.data.user.id });
    assert.equal(f2Products.length, 0, "Dropped SELL draft must NOT create a product");
    const dropLog = await VoiceCallLog.findOne({ callId: dropCallId });
    assert.equal(dropLog.outcome, "dropped");
    assert.equal(dropLog.duration, 22);

    // 9. Silence (3x -> hangup) & Invalid key (3x -> return to MAIN_MENU)
    const silCallId = `sil-${rand}`;
    cleanup.callIds.push(silCallId);
    await callStep({ callId: silCallId, callerNumber: f2Mobile, step: "0", isStart: true });
    const sil1 = await callStep({ callId: silCallId, callerNumber: f2Mobile, step: "1", digits: "" });
    const sil2 = await callStep({ callId: silCallId, callerNumber: f2Mobile, step: "2", digits: "" });
    const sil3 = await callStep({ callId: silCallId, callerNumber: f2Mobile, step: "3", digits: "" });
    assert.equal(sil1.data.action, "gather");
    assert.equal(sil2.data.action, "gather");
    assert.equal(sil3.data.action, "hangup");

    const invCallId = `inv-${rand}`;
    cleanup.callIds.push(invCallId);
    await callStep({ callId: invCallId, callerNumber: f2Mobile, step: "0", isStart: true });
    await callStep({ callId: invCallId, callerNumber: f2Mobile, step: "1", digits: "2" });
    await callStep({ callId: invCallId, callerNumber: f2Mobile, step: "2", digits: "7391#" });
    await callStep({ callId: invCallId, callerNumber: f2Mobile, step: "3", digits: "1" }); // Enter SELL_CROP
    await callStep({ callId: invCallId, callerNumber: f2Mobile, step: "4", digits: "9" }); // Invalid 1
    await callStep({ callId: invCallId, callerNumber: f2Mobile, step: "5", digits: "9" }); // Invalid 2
    const inv3 = await callStep({ callId: invCallId, callerNumber: f2Mobile, step: "6", digits: "9" }); // Invalid 3 -> back to MAIN_MENU!
    assert.equal(inv3.data.state, "MAIN_MENU");

    // 10. 5 wrong PINs lock phone login for 15 minutes
    const lockCall1 = `lock1-${rand}`;
    const lockCall2 = `lock2-${rand}`;
    cleanup.callIds.push(lockCall1, lockCall2);
    await callStep({ callId: lockCall1, callerNumber: f2Mobile, step: "0", isStart: true });
    await callStep({ callId: lockCall1, callerNumber: f2Mobile, step: "1", digits: "2" });
    await callStep({ callId: lockCall1, callerNumber: f2Mobile, step: "2", digits: "0000#" }); // fail 1
    await callStep({ callId: lockCall1, callerNumber: f2Mobile, step: "3", digits: "0000#" }); // fail 2
    await callStep({ callId: lockCall1, callerNumber: f2Mobile, step: "4", digits: "0000#" }); // fail 3 -> hangup

    await callStep({ callId: lockCall2, callerNumber: f2Mobile, step: "0", isStart: true });
    await callStep({ callId: lockCall2, callerNumber: f2Mobile, step: "1", digits: "2" });
    await callStep({ callId: lockCall2, callerNumber: f2Mobile, step: "2", digits: "0000#" }); // fail 4
    await callStep({ callId: lockCall2, callerNumber: f2Mobile, step: "3", digits: "0000#" }); // fail 5 -> locked 15m

    // Even valid PIN is now blocked while locked!
    const lockedTry = `lock3-${rand}`;
    cleanup.callIds.push(lockedTry);
    await callStep({ callId: lockedTry, callerNumber: f2Mobile, step: "0", isStart: true });
    await callStep({ callId: lockedTry, callerNumber: f2Mobile, step: "1", digits: "2" });
    const blockedValidPin = await callStep({ callId: lockedTry, callerNumber: f2Mobile, step: "2", digits: "7391#" });
    assert.equal(blockedValidPin.data.action, "hangup");

    // Verify PIN never appears in any VoiceSession or VoiceCallLog
    const allSessions = await VoiceSession.find({ callId: { $in: cleanup.callIds } });
    const allLogs = await VoiceCallLog.find({ callId: { $in: cleanup.callIds } });
    const serialized = JSON.stringify({ allSessions, allLogs });
    assert(!serialized.includes("4829"), "PIN 4829 must NEVER appear in sessions or logs");
    assert(!serialized.includes("7391"), "PIN 7391 must NEVER appear in sessions or logs");
    assert(!serialized.includes(f1Mobile), "Full phone number must NEVER appear in sessions or logs");

    console.log("PASS: Auth PIN + lockout, unknown/buyer block, SELL + AGMARK + marketplace, WANTED + buyer notif, SUMMARY, TRANSPORT + collection, concurrency, dropped call, silence, 3-strike invalid, duplicate dedup, and PIN/phone masking all verified!");
  } finally {
    if (cleanup.orderIds.length) await Order.deleteMany({ _id: { $in: cleanup.orderIds } });
    if (cleanup.reqIds.length) {
      await RequirementResponse.deleteMany({ requirementId: { $in: cleanup.reqIds } });
      await BuyerRequirement.deleteMany({ _id: { $in: cleanup.reqIds } });
    }
    if (cleanup.productIds.length) await Product.deleteMany({ _id: { $in: cleanup.productIds } });
    if (cleanup.callIds.length) {
      await VoiceWebhookEvent.deleteMany({ callId: { $in: cleanup.callIds } });
      await VoiceCallLog.deleteMany({ callId: { $in: cleanup.callIds } });
      await VoiceSession.deleteMany({ callId: { $in: cleanup.callIds } });
    }
    if (cleanup.userIds.length) {
      await Notification.deleteMany({ userId: { $in: cleanup.userIds } });
      await PurchaseRequest.deleteMany({ farmerId: { $in: cleanup.userIds } });
      await User.deleteMany({ _id: { $in: cleanup.userIds } });
    }
    await mongoose.disconnect();
  }

  console.log("=== Step B Voice Assistant Tests PASSED ===");
}

run().catch((err) => {
  console.error("Step B voice test failed:", err);
  process.exit(1);
});
