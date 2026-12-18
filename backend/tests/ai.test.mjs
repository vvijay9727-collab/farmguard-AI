import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { generateFarmingReply, GeminiServiceError } from "../services/geminiService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const BASE_URL = `http://127.0.0.1:${process.env.PORT || 5000}`;
const REAL_GEMINI_KEY = process.env.GEMINI_API_KEY || "";

async function jsonReq(urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (REAL_GEMINI_KEY) {
    assert.ok(!text.includes(REAL_GEMINI_KEY), "SECURITY LEAK: GEMINI_API_KEY appeared in HTTP response!");
  }
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function registerTempUser(role, label) {
  const suffix = String(Math.floor(100000 + Math.random() * 900000));
  const mobile = `${role === "farmer" ? "79" : "78"}${suffix}12`;
  const res = await jsonReq("/api/auth/register", {
    method: "POST",
    body: {
      name: `${label} ${suffix}`,
      mobile,
      password: "Password123",
      role,
      preferredLanguage: "en",
      location: "Guntur, AP",
    },
  });
  assert.equal(res.status, 201, `Failed registering ${role}: ${JSON.stringify(res.data)}`);
  return res.data.token;
}

async function main() {
  console.log("=== Step 9 AI Assistant Tests ===");

  // 0. Health check
  const health = await jsonReq("/api/health");
  assert.equal(health.status, 200);
  console.log("0. Backend /api/health OK");

  // 1. Register two isolated test users (farmer & buyer)
  const farmerToken = await registerTempUser("farmer", "AI Farmer");
  const buyerToken = await registerTempUser("buyer", "AI Buyer");
  console.log("1. Registered isolated farmer & buyer users");

  // 2. Input validation checks
  const emptyRes = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: farmerToken,
    body: { message: "   ", language: "en" },
  });
  assert.equal(emptyRes.status, 400);
  assert.equal(emptyRes.data.errorCode, "VALIDATION_ERROR");

  const longRes = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: farmerToken,
    body: { message: "a".repeat(1001), language: "en" },
  });
  assert.equal(longRes.status, 400);
  assert.equal(longRes.data.errorCode, "MESSAGE_TOO_LONG");

  const badLangRes = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: farmerToken,
    body: { message: "How to grow tomato?", language: "fr" },
  });
  assert.equal(badLangRes.status, 400);
  console.log("2. Empty, >1000 char, and invalid-language validation checks passed");

  // 2b. Verify voice inputMethod is accepted and persisted in ChatHistory
  const voiceChatRes = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: farmerToken,
    body: {
      message: "When should I water paddy?",
      language: "en",
      inputMethod: "voice",
    },
  });
  assert.equal(voiceChatRes.status, 200, `Voice inputMethod chat failed: ${JSON.stringify(voiceChatRes.data)}`);
  assert.equal(voiceChatRes.data.userMessage?.inputMethod, "voice");
  const voiceHistoryRes = await jsonReq(`/api/ai/conversations/${voiceChatRes.data.conversationId}`, {
    token: farmerToken,
  });
  assert.equal(voiceHistoryRes.status, 200);
  assert.equal(voiceHistoryRes.data.messages[0]?.inputMethod, "voice");
  console.log("2b. Voice inputMethod persisted and retrieved from ChatHistory");

  // 3. Real Gemini Q&A in English + follow-up context
  const enQuestion = "Which crop is good for red soil in the Kharif season?";
  const enRes = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: farmerToken,
    body: { message: enQuestion, language: "en" },
  });
  assert.equal(enRes.status, 200, `English chat failed: ${JSON.stringify(enRes.data)}`);
  assert.ok(enRes.data.conversationId, "Expected conversationId");
  assert.ok(enRes.data.answer.length > 30, "Expected meaningful English answer");
  assert.ok(
    enRes.data.answer.toLowerCase().includes("ai suggestion"),
    `Expected AI disclaimer in English reply, got: ${enRes.data.answer}`
  );
  console.log("\n[EN Reply Sample]:\n" + enRes.data.answer);

  // Follow-up in same conversation (tests last-10 context loading)
  const followUpRes = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: farmerToken,
    body: {
      message: "How much water does it need?",
      language: "en",
      conversationId: enRes.data.conversationId,
    },
  });
  assert.equal(followUpRes.status, 200, `Follow-up failed: ${JSON.stringify(followUpRes.data)}`);
  assert.equal(followUpRes.data.conversationId, enRes.data.conversationId);
  assert.ok(followUpRes.data.answer.length > 20);
  console.log("\n[EN Follow-up Reply Sample]:\n" + followUpRes.data.answer);

  // 4. Real Gemini Q&A in Telugu & Hindi
  const teRes = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: farmerToken,
    body: {
      message: "నా వరి ఆకులు పసుపు రంగులోకి మారుతున్నాయి. ఏం చేయాలి?",
      language: "te",
    },
  });
  assert.equal(teRes.status, 200, `Telugu chat failed: ${JSON.stringify(teRes.data)}`);
  assert.ok(/[\u0C00-\u0C7F]/.test(teRes.data.answer), "Expected Telugu script output");
  console.log("\n[TE Reply Sample]:\n" + teRes.data.answer);

  const hiRes = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: farmerToken,
    body: {
      message: "मेरी धान की पत्तियां पीली हो रही हैं, क्या करूं?",
      language: "hi",
    },
  });
  assert.equal(hiRes.status, 200, `Hindi chat failed: ${JSON.stringify(hiRes.data)}`);
  assert.ok(/[\u0900-\u097F]/.test(hiRes.data.answer), "Expected Hindi script output");
  console.log("\n[HI Reply Sample]:\n" + hiRes.data.answer);

  // 5. List and get conversations + verify cross-user isolation (403)
  const listRes = await jsonReq("/api/ai/conversations", { token: farmerToken });
  assert.equal(listRes.status, 200);
  assert.ok(listRes.data.conversations.length >= 3);

  const getOwn = await jsonReq(`/api/ai/conversations/${enRes.data.conversationId}`, {
    token: farmerToken,
  });
  assert.equal(getOwn.status, 200);
  assert.equal(getOwn.data.messages.length, 4); // 2 user + 2 assistant turns

  const crossRead = await jsonReq(`/api/ai/conversations/${enRes.data.conversationId}`, {
    token: buyerToken,
  });
  assert.equal(crossRead.status, 403, `Expected 403 for cross-user read, got ${crossRead.status}`);

  const crossAppend = await jsonReq("/api/ai/chat", {
    method: "POST",
    token: buyerToken,
    body: {
      message: "Hijack test",
      language: "en",
      conversationId: enRes.data.conversationId,
    },
  });
  assert.equal(crossAppend.status, 403, `Expected 403 for cross-user append, got ${crossAppend.status}`);

  const crossDelete = await jsonReq(`/api/ai/conversations/${enRes.data.conversationId}`, {
    method: "DELETE",
    token: buyerToken,
  });
  assert.equal(crossDelete.status, 403, `Expected 403 for cross-user delete, got ${crossDelete.status}`);
  console.log("\n5. Cross-user 403 protection (read, append, delete) passed");

  // Delete one test conversation properly as owner
  const delOwn = await jsonReq(`/api/ai/conversations/${hiRes.data.conversationId}`, {
    method: "DELETE",
    token: farmerToken,
  });
  assert.equal(delOwn.status, 200);
  const afterDel = await jsonReq(`/api/ai/conversations/${hiRes.data.conversationId}`, {
    token: farmerToken,
  });
  assert.equal(afterDel.status, 404);
  console.log("6. Owner conversation delete passed (followed by 404)");

  // 7. Error mapping checks (missing key & invalid key) using direct service unit calls
  const savedKey = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = "";
    await assert.rejects(
      () => generateFarmingReply({ message: "test", language: "en", history: [] }),
      (err) => err instanceof GeminiServiceError && err.code === "AI_MISSING_KEY"
    );

    process.env.GEMINI_API_KEY = "invalid-key-value-12345";
    await assert.rejects(
      () => generateFarmingReply({ message: "test", language: "en", history: [] }),
      (err) => err instanceof GeminiServiceError && err.code === "AI_INVALID_KEY"
    );
    console.log("7. Service missing/invalid API key error mapping passed (no fake answers)");
  } finally {
    process.env.GEMINI_API_KEY = savedKey;
  }

  // 8. Per-user rate limit check on /api/ai/chat (using isolated buyerToken with empty message so Gemini quota isn't wasted)
  let hitRateLimit = false;
  for (let i = 0; i < 25; i++) {
    const r = await jsonReq("/api/ai/chat", {
      method: "POST",
      token: buyerToken,
      body: { message: "", language: "en" },
    });
    if (r.status === 429) {
      assert.equal(r.data.errorCode, "RATE_LIMIT");
      hitRateLimit = true;
      break;
    }
  }
  assert.ok(hitRateLimit, "Expected 429 RATE_LIMIT within 25 rapid requests on /api/ai/chat");
  console.log("8. Per-user rate limiting (429 RATE_LIMIT) passed");

  console.log("\nALL STEP 9 AI TESTS PASSED!");
}

main().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
