import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const BASE = `http://127.0.0.1:${process.env.PORT || 5000}`;

async function jsonReq(urlPath, { method = "GET", token, body, headers = {} } = {}) {
  const finalHeaders = { "Content-Type": "application/json", ...headers };
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: finalHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function registerUser(role) {
  const suffix = String(Math.floor(100000 + Math.random() * 900000));
  const mobile = `${role === "farmer" ? "74" : "73"}${suffix}56`;
  const res = await jsonReq("/api/auth/register", {
    method: "POST",
    body: {
      name: `Sync ${role} ${suffix}`,
      mobile,
      password: "Password123",
      role,
      preferredLanguage: "en",
      location: "Guntur, AP",
    },
  });
  assert.equal(res.status, 201);
  return res.data;
}

async function main() {
  console.log("=== Step 13A Idempotency & Conflict Version Tests ===");

  const health = await jsonReq("/api/health");
  assert.equal(health.status, 200);

  const farmer = await registerUser("farmer");
  const buyer = await registerUser("buyer");
  const fToken = farmer.token;
  const bToken = buyer.token;

  // 1. Idempotency-Key duplicate prevention on POST /api/farms, /api/crops, /api/products
  const farmKey = `idem-farm-${Date.now()}`;
  const farmPayload = {
    farmName: "Offline Sync Farm",
    location: "Tenali, AP",
    area: 3,
    areaUnit: "acre",
  };
  const f1 = await jsonReq("/api/farms", {
    method: "POST",
    token: fToken,
    headers: { "Idempotency-Key": farmKey },
    body: farmPayload,
  });
  const f2 = await jsonReq("/api/farms", {
    method: "POST",
    token: fToken,
    headers: { "Idempotency-Key": farmKey },
    body: farmPayload,
  });
  assert.equal(f1.status, 201);
  assert.equal(f2.status, 201);
  assert.equal(f1.data.farm.id, f2.data.farm.id, "Duplicate POST must return identical farm ID");

  const cropKey = `idem-crop-${Date.now()}`;
  const cropPayload = {
    cropName: "Black Gram",
    farmId: f1.data.farm.id,
    plantingDate: "2026-08-01",
    expectedHarvestDate: "2026-11-15",
    status: "growing",
  };
  const c1 = await jsonReq("/api/crops", {
    method: "POST",
    token: fToken,
    headers: { "Idempotency-Key": cropKey },
    body: cropPayload,
  });
  const c2 = await jsonReq("/api/crops", {
    method: "POST",
    token: fToken,
    headers: { "Idempotency-Key": cropKey },
    body: cropPayload,
  });
  assert.equal(c1.status, 201);
  assert.equal(c1.data.crop.id, c2.data.crop.id, "Duplicate POST must return identical crop ID");
  assert.equal(c1.data.crop.version, 1);

  const prodKey = `idem-prod-${Date.now()}`;
  const prodPayload = {
    productName: "Sona Masoori Rice",
    category: "grains",
    quantity: 50,
    unit: "quintal",
    pricePerUnit: 2400,
    harvestDate: "2026-11-20",
    location: "Tenali, AP",
    uploadedImages: ["/uploads/sample-test.jpg"],
  };
  const p1 = await jsonReq("/api/products", {
    method: "POST",
    token: fToken,
    headers: { "Idempotency-Key": prodKey },
    body: prodPayload,
  });
  const p2 = await jsonReq("/api/products", {
    method: "POST",
    token: fToken,
    headers: { "Idempotency-Key": prodKey },
    body: prodPayload,
  });
  assert.equal(p1.status, 201);
  assert.equal(p2.status, 201);
  assert.equal(p1.data.product.id, p2.data.product.id, "Duplicate POST must return identical product ID");
  assert.equal(p1.data.product.version, 1);
  console.log("PASS 1: Idempotency-Key prevents duplicates on farms, crops, and products");

  // 2. Crop version conflict on edit + stale delete
  const cEditOk = await jsonReq(`/api/crops/${c1.data.crop.id}`, {
    method: "PUT",
    token: fToken,
    body: { status: "harvested", baseVersion: 1 },
  });
  assert.equal(cEditOk.status, 200);
  assert.equal(cEditOk.data.crop.version, 2);

  const cEditConflict = await jsonReq(`/api/crops/${c1.data.crop.id}`, {
    method: "PUT",
    token: fToken,
    body: { notes: "Stale edit", baseVersion: 1 },
  });
  assert.equal(cEditConflict.status, 409);
  assert.equal(cEditConflict.data.errorCode, "VERSION_CONFLICT");
  assert.equal(cEditConflict.data.serverData.version, 2);

  const cDeleteConflict = await jsonReq(`/api/crops/${c1.data.crop.id}?baseVersion=1`, {
    method: "DELETE",
    token: fToken,
  });
  assert.equal(cDeleteConflict.status, 409);
  assert.equal(cDeleteConflict.data.errorCode, "VERSION_CONFLICT");
  console.log("PASS 2: Crop stale edit & stale delete return 409 VERSION_CONFLICT with serverData");

  // 3. Buyer order acceptance reduces product stock & increments Product.version -> farmer stale offline stock edit conflicts!
  const reqRes = await jsonReq("/api/requests", {
    method: "POST",
    token: bToken,
    body: {
      productId: p1.data.product.id,
      quantity: 10,
      proposedPrice: 2400,
    },
  });
  assert.equal(reqRes.status, 201);

  const accRes = await jsonReq(`/api/requests/${reqRes.data.request.id}/accept`, {
    method: "POST",
    token: fToken,
  });
  assert.equal(accRes.status, 200);

  // Farmer tries stale offline quantity update with baseVersion: 1 -> MUST conflict!
  const staleQtyRes = await jsonReq(`/api/products/${p1.data.product.id}/quantity`, {
    method: "PATCH",
    token: fToken,
    body: { quantity: 45, baseVersion: 1 },
  });
  assert.equal(staleQtyRes.status, 409);
  assert.equal(staleQtyRes.data.errorCode, "VERSION_CONFLICT");
  assert.equal(staleQtyRes.data.serverData.quantity, 40);
  assert.equal(staleQtyRes.data.serverData.version, 2);
  console.log("PASS 3: Buyer-accepted stock reduction increments version & blocks stale farmer quantity overwrite (409)");

  console.log("\nALL STEP 13A BACKEND TESTS PASSED!");
}

main().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
