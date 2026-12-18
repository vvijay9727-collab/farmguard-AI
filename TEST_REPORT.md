# FarmGuard AI — Final Quality Pass & Test Report (Step 14A)

**Date:** 2026-12-18  
**Architecture:** Two roles only (`farmer` and `buyer`) — zero admin role, routes, controllers, seed scripts, notifications, or UI elements.  
**Test Environment:** Node.js `v24.21.0`, Express `4.21.2`, MongoDB `127.0.0.1:27017` (`farmguard_ai`), Vite `6.4.6` preview (`http://localhost:4173`), Backend API (`http://localhost:5000`), Headless Chromium (Playwright worker + Lighthouse CLI).

---

## 1. Requirement Audit (`PROJECT_SPEC.md.txt` Sections 1–20)

| Spec Section | Requirement | Status | Verification Evidence / Notes |
| --- | --- | --- | --- |
| **Sec 1 & 2** | Core objective & MERN + Vite + Tailwind + Lucide stack; two separate portals (`farmer`, `buyer`) | **Done and verified** | Inspected `package.json`, `frontend/`, `backend/`; built and served live. |
| **Sec 3** | Farmer-friendly UI/UX: large buttons, simple icons, high contrast, mobile-first, 72px mic, audio instructions, no charts/tables | **Done and verified** | Tested at `360x780` viewport (`horizScrollDelta: 0`, `smallButtonsCount: 0`); audio Listen buttons verified on AI & Weather cards/pages. |
| **Sec 4** | Multilingual system (`te`, `hi`, `en`), Context + hook, switcher, persistent preference | **Done and verified** | Programmatic parity check across `en.js`, `te.js`, `hi.js`: **742 keys**, `missTe: []`, `missHi: []`, zero hardcoded JSX English text found. |
| **Sec 5** | Voice-first AI Assistant (`SpeechRecognition` `te-IN`/`hi-IN`/`en-IN`, interim text, no auto-send default, `SpeechSynthesis`, Voice Check panel) | **Partial** | Code inspected (`useSpeechRecognition.js`, `useSpeechSynthesis.js`, `AiAssistantPage.jsx`); live text chat & TTS tested in Chrome earlier (Step 10); Telugu/Hindi local TTS voices and Chrome live mic in headless sandbox could not be verified interactively in Step 14A (`offline` / Chromium sandbox limits). |
| **Sec 6** | Google Gemini AI text chat (`geminiService.js`, dynamic system instruction, no invented doses, last 10 context messages, rate limits, honest errors) | **Done and verified** | `npm run test:ai` PASSED on 2026-12-18 (EN, TE, HI real Gemini answers, follow-up context, invalid-key error mapping, `429` rate limit, cross-user `403`). |
| **Sec 7** | Farmer Dashboard (`Talk to AI Assistant` & `Sell My Products` prominent, live counts, compact Weather, recent notifications) | **Done and verified** | Verified on `http://localhost:4173/farmer/dashboard` with live counts (`Saved Farms: 1`, `My Listed Products: 1`, `My Orders: 2`, `Messages Unread: 1`, `Weather: 28.1°C`). |
| **Sec 8** | Farm & Crop management (`Farm`, `Crop`, CRUD, farm delete protects crops) | **Done and verified** | Verified in Step 4 and re-tested via `test:offline` and `test:step14a` (`POST /api/farms`, `POST /api/crops`, cross-user 403/404). |
| **Sec 9A** | Farmer Product listings (photos <=5, 2MB, magic-byte check, sharp 320px WebP thumbnails, crop prefill, farmer controls price) | **Done and verified** | Verified in `test:step13b`, `test:step14a` (spoofed `.exe` upload rejected `400`; PNG -> `-thumb.webp` 320px), and live browser dashboard `GET /api/products` `200`. |
| **Sec 9B–9C** | Buyer Marketplace (search, category/location/price/qty filters, sort, compare 2–3 items, zero privacy leaks) | **Done and verified** | Verified in `test:step14a` (search + filters + compare) and live `/buyer/marketplace` reload in Normal & Low-Data modes. |
| **Sec 9D–9F** | Direct Purchase Requests, Negotiation (`offers[]`), Order creation, atomic stock reservation, lifecycle, offline payment, direct chat + per-order phone consent, collection schedule | **Done and verified** | Verified across `test:transactions`, `test:messaging`, and `test:step14a` (all concurrency, stock restoration, phone consent toggle/revoke, and collection scheduling checks passed). |
| **Sec 9G** | Buyer Dashboard (prominent Marketplace/Search, live counts, messages, notifications, profile, AI link) | **Done and verified** | Verified live at `http://localhost:4173/buyer/dashboard` at `360x780` viewport (`horizScrollDelta: 0`). |
| **Sec 10** | Platform Governance Without Admin (direct farmer-buyer transactions, zero admin role/routes) | **Done and verified** | Zero `\badmin\b` references in `frontend/src` and `backend/{models,routes,controllers,middleware,services,utils,server.js}`. `ALLOWED_ROLES = ["farmer", "buyer"]`. |
| **Sec 11** | Weather integration (metric real API, 30m cache, <=3h stale flag, forecast-based warnings, rule suggestions, cron weather alerts) | **Done and verified** | `npm run test:weather` PASSED on 2026-12-18 (live Tenali weather vs Open-Meteo, unit threshold warnings, duplicate-free cron alerts) and live `/farmer/weather` rendered cleanly at `360px`. |
| **Sec 12** | Multilingual Notifications, scheduled reminders, SMS-ready (`SMS_PROVIDER=none`, callback-only `delivered`, Profile opt-in) | **Done and verified** | Verified in `test:notifications` and `test:step13b` (`Mocked SMS Failure`, `clamped "sent" until signed webhook`). |
| **Sec 13A–I** | PWA (`vite-plugin-pwa`), per-user IndexedDB, offline queue + `Idempotency-Key` + `409` conflict resolution, Low-Data mode, 32-topic × 3-lang Offline FAQ, IVR placeholder & doc | **Partial** | `dist/sw.js` precache (68 entries, `941.36 KiB`), SW route exclusions, backend `test:offline`, `test:step13b` (FAQ safety + 18 searches + `lite=true`/gzip), and online Low-Data browser toggles are **Done and verified**. Full live-browser offline switch (`page.setOffline`) on `/farmer/ai` and `Slow 3G` DevTools bandwidth throttling are **Done but not verified** in Step 14A due to isolated Playwright worker restrictions. IVR & Feature-Phone workflows remain **architecture/placeholder only** per Step 13B scope. |
| **Sec 14** | Two-role Auth (`farmer`/`buyer`), bcrypt, JWT expiry & strong startup secret check, role route guards | **Done and verified** | Verified in `test:step14a` (`validateJwtSecretConfig()`, expired/invalid JWT `401`, `"admin"` role rejection `400`, bidirectional `403`, Logout redirect). |
| **Sec 15** | MongoDB Mongoose schemas (Users, Farms, Crops, Products, PurchaseRequests, Orders, Messages, Notifications, ChatHistory + SmsLog/IdempotencyRecord) | **Done and verified** | Verified all models in `backend/models/` and exercised against `farmguard_ai`. |
| **Sec 16–19** | Project architecture, security middleware (Helmet, strict CORS, rate limits, NoSQL sanitization, prod error masking), test verification, deployment/README docs, no IoT | **Done and verified** | Hardened in Step 14A and verified via `test:step14a`; root `package.json` scripts updated (`dev`, `build`, `start`, `preview`, `test`). Zero IoT code exists. |

---

## 2. End-to-End Test Scenarios (A–J)

| Scenario | Scope Tested | Result | Evidence |
| --- | --- | --- | --- |
| **A** | Farmer registers in Telugu (`te`), adds Farm (`Tenali`), adds Crop, lists `50` quintals Paddy at `Rs 2300` with PNG photo (`-thumb.webp` created) | **PASS** | `npm run test:step14a`: HTTP `201` on register/farm/crop/product, `quantity: 50`, `pricePerUnit: 2300`, `320px` thumbnail created, spoofed `.exe` rejected (`400`). |
| **B** | Buyer registers in Hindi (`hi`), finds Paddy via marketplace `search` + `category` + `minPrice`/`maxPrice` + `sort`, compares 2 items | **PASS** | `npm run test:step14a`: HTTP `200` on filtered search and `/api/marketplace/compare?ids=...`; zero farmer mobile/email in payloads. |
| **C** | Buyer requests `10`q -> Farmer counters `2400` -> Buyer counters `2350` -> Farmer accepts -> Order (`Rs 23,500`) created, stock `50 -> 40`, status `collection_scheduled -> ready_for_pickup -> in_transit -> completed`, offline payment marked | **PASS** | `npm run test:step14a` + `npm run test:transactions`: atomic update decreased stock `50 -> 40`; all lifecycle transitions returned HTTP `200`. |
| **D** | Direct messaging on request + third user blocked + per-order phone consent toggle & revocation | **PASS** | `npm run test:step14a` + `npm run test:messaging`: phone omitted before consent, visible (`90...`) after `sharePhone: true`, hidden again after `sharePhone: false`; third user received `403`. |
| **E** | Notifications reach Farmer in Telugu (`te`) and Buyer in Hindi (`hi`); actor never notified of own action | **PASS** | `npm run test:step14a` + `npm run test:notifications`: Farmer notifications stored with `language: "te"`, Buyer with `language: "hi"`; actor check verified (`PASS 2`). |
| **F** | AI Assistant in Telugu, Hindi, and English (text + voice persistence), follow-up context, honest error handling | **PASS** | `npm run test:ai` PASSED (live EN/TE/HI Gemini answers, `"Red soil"` -> `"how much water"` follow-up, `inputMethod: "voice"`, invalid key -> `400`, rate limit -> `429`), plus live `/farmer/ai` render verified in browser. Live Chrome mic STT in headless sandbox not re-run in Step 14A (tested in Step 10). |
| **G** | Weather page with real data, forecast warnings, honest errors | **PASS** | `npm run test:weather` PASSED (live WeatherAPI Tenali `28.1°C` vs Open-Meteo `29°C`, unit threshold warnings, `WEATHER_TIMEOUT` failure safety) + live `/farmer/weather` (`360px`) rendered in browser. |
| **H** | Offline queueing, reconnect sync without duplicates (`Idempotency-Key`), and `409 VERSION_CONFLICT` handling | **Partial (Backend verified)** | `npm run test:offline` PASSED on 2026-12-18 (`PASS 1–3`: `Idempotency-Key` dedup + `409` stale crop/product conflict). Browser IndexedDB queue + UI conflict flow verified earlier in Step 13A; headless Playwright worker does not support `page.setOffline` to re-run offline UI toggles in Step 14A. |
| **I** | Low-Data mode (header/Profile toggles, 6/page `"Load more"`, `"Tap to load photo"`, gzip + `lite=true`) and 3-language Offline FAQ | **PASS** | Browser verified Normal (11 reqs, 12 items, auto images) vs Low-Data (10 reqs, 0 image reqs, 6 items + `"Load more"`, `"Tap to load photo"`). `npm run test:step13b` passed 18 FAQ searches across EN/TE/HI + zero chemical audit. |
| **J** | Logout clears session, blocks protected routes, and clears user offline caches | **Partial (UI redirect + code verified)** | Browser clicked Logout on `/buyer/marketplace` -> redirected to `/buyer/auth` and revisiting `/buyer/marketplace` was immediately blocked (`revisitBlocked: true`). Inspected `AuthContext.jsx` + `offlineDb.js`: `logout()` deletes `fg-own-api-cache`, `fg-marketplace-cache`, `localStorage` snapshot/token, and per-user IndexedDB database (`deleteDB`). Direct DevTools/IDB inspection from Playwright script was unavailable due to sandbox `evaluate` limits. |

---

## 3. Security Review

### Core Security Checks
- **Zero Admin Surfaces:** `Select-String` across `frontend/src` and `backend/{config,controllers,middleware,models,routes,services,utils,server.js}` matching `\badmin\b` returned **0 matches**. No admin seed scripts, controllers, routes, or translations exist.
- **Role Enum & Rejection:** `User.schema.path("role").enumValues` is strictly `["farmer", "buyer"]`. Registration attempts with `"admin"`, `"superadmin"`, `"moderator"`, and `"broker"` all returned HTTP `400`.
- **Passwords:** Hashed with `bcryptjs` (`$2...`), stored in `passwordHash` with `select: false`, and stripped from `toSafeJSON()` and all API responses.
- **Phone / Email Privacy:** Verified absent from marketplace list, compare, request, order (before consent), and message responses in `test:transactions`, `test:messaging`, and `test:step14a`.
- **Secrets & `.gitignore`:**
  - `.env` is listed in [.gitignore](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/.gitignore) (lines 5–7).
  - Scanned `frontend/src` and built `frontend/dist/assets/*.js`: **0 occurrences** of API keys (`GEMINI_API_KEY`, `WEATHER_API_KEY`, `JWT_SECRET`, or key substrings).
  - Repository status check (`git log`): this folder is **not initialized as a git repository yet**, so git commit history could not be inspected.
- **Input Validation, NoSQL Injection & XSS:**
  - `sanitizeNoSqlInput` in [securityMiddleware.js](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/backend/middleware/securityMiddleware.js) recursively strips `$`, `.`, `__proto__`, `constructor`, and `prototype` keys across `req.body`, `req.query`, and `req.params`. Verified `{ mobile: { $ne: "" }, password: { $gt: "" } }` fails safely (`400`) without bypassing auth.
  - `express.json({ limit: "256kb" })` caps JSON payload sizes.
  - XSS: `Select-String` across `frontend/src` confirmed **0** `dangerouslySetInnerHTML` or `innerHTML` uses; backend message text strips `<`/`>` tags before persistence.
- **Helmet, Strict CORS, Rate Limits & Error Handling:**
  - `helmet` enabled cleanly with `crossOriginResourcePolicy: "cross-origin"` and `X-Content-Type-Options: nosniff` on `/uploads`.
  - Strict CORS allow-list (`CORS_ORIGINS` / `FRONTEND_URL`, rejecting `*` in production, normalizing trailing slashes): verified `Origin: https://evil-attacker.example` rejected (`403`, JSON error with no stack trace).
  - Rate limiters enforced on `/auth/login`, `/auth/register`, `/messages`, `/ai/chat`, and `/weather`.
  - `globalErrorHandler` masks internal errors and stack traces when `NODE_ENV=production` (verified unit test returning `500 {"error":"Internal server error."}`).
- **File Upload Safety:** `uploadMiddleware.js` restricts JPG/PNG/WEBP (`max 2 MB`, `max 5 files`), generates `crypto.randomBytes(12)` filenames, checks actual file magic bytes (verified disguised `.exe` rejected `400`), and serves `/uploads` as static assets with `nosniff`.
- **Overselling & Duplicate Orders:** Re-ran `npm run test:transactions`: simultaneous accepts produce only **1** order (`200` + `409`), over-stock fails (`409`), competing buyers cannot oversell, and concurrent cancels restore stock once.
- **JWT Expiry & Startup Secret Check:** Tokens expire in `7d`; `validateJwtSecretConfig()` refuses startup if `JWT_SECRET` is missing, default/placeholder, `< 16` chars (`dev`), or `< 32` chars (`production`); invalid/expired tokens return clear `401` JSON errors.
- **Service Worker Cache Safety:** Inspected generated [frontend/dist/sw.js](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/frontend/dist/sw.js): Workbox registers runtime caches **only** for `GET /uploads/*` (`CacheFirst`), `GET /api/(farms|crops|products)` (`NetworkFirst`), and `GET /api/marketplace/products` (`NetworkFirst`). `auth`, `ai`, `messages`, `orders`, `requests`, `notifications`, and all `POST`/`PUT`/`PATCH`/`DELETE` routes are never cached.

### 11 Cross-User Ownership Isolation Probes (All Verified Passed `403`/`404`)
1. `GET /api/farms/:id` (Farmer 2 -> Farmer 1 farm): **404/403 blocked**
2. `PUT /api/farms/:id` (Farmer 2 -> Farmer 1 farm): **404/403 blocked**
3. `DELETE /api/crops/:id` (Farmer 2 -> Farmer 1 crop): **404/403 blocked**
4. `PUT /api/products/:id` (Farmer 2 -> Farmer 1 product): **404/403 blocked**
5. `DELETE /api/products/:id` (Farmer 2 -> Farmer 1 product): **404/403 blocked**
6. `GET /api/requests/:id` (Buyer 2 -> Buyer 1 request): **403 blocked**
7. `POST /api/requests/:id/cancel` (Buyer 2 -> Buyer 1 request): **403 blocked**
8. `GET /api/orders/:id` (Farmer 2 -> Farmer 1 order): **403 blocked**
9. `GET /api/messages/conversation/:reqId` (Buyer 2 -> Buyer 1 conversation): **403 blocked**
10. `PATCH /api/notifications/:id/read` (Farmer 2 -> Farmer 1 notification): **404/403 blocked**
11. `GET /api/ai/conversations/:id` (Buyer 2 -> Farmer 1 AI chat): **404/403 blocked**

### Route Security & Ownership Matrix

| Route Prefix | Endpoint(s) | Auth Middleware | Role Middleware | Ownership / Guard |
| --- | --- | --- | --- | --- |
| `/api/health` | `GET /api/health` | Public | None | DB readiness check only; no sensitive data |
| `/api/auth` | `POST /register`, `POST /login` | Public | Rejects role outside `farmer`/`buyer` | `loginLimiter` / `registerLimiter`, bcrypt compare |
| `/api/auth` | `GET /me`, `PUT/PATCH /update-profile` | `requireAuth` | Implicit via loaded user | Operates strictly on `req.user._id` |
| `/api/auth` | `GET /farmer-access`, `GET /buyer-access` | `requireAuth` | `farmer` / `buyer` | Role-scoped verification only |
| `/api/farms` | `POST`, `GET`, `GET /:id`, `PUT/PATCH /:id`, `DELETE /:id` | `requireAuth` | `requireRole("farmer")` | `farmerId === req.user._id`, `idempotencyGuard` on `POST` |
| `/api/crops` | `POST`, `GET`, `GET /:id`, `PUT/PATCH /:id`, `DELETE /:id` | `requireAuth` | `requireRole("farmer")` | `farmerId === req.user._id`, `idempotencyGuard` on `POST` |
| `/api/products` | `POST`, `POST /upload-images`, `GET`, `GET /:id`, `PUT/PATCH /:id`, `PATCH /:id/(quantity\|price\|availability)`, `DELETE /:id` | `requireAuth` | `requireRole("farmer")` | `farmerId === req.user._id`, Multer + magic-byte checks, `idempotencyGuard` |
| `/api/marketplace` | `GET /products`, `GET /products/:id`, `GET /compare` | `requireAuth` | `requireRole("buyer")` | Read-only available listings; strips private phone/email |
| `/api/requests` | `POST /` (buyer), `POST /:id/reject` (farmer), `POST /:id/cancel` (buyer), `GET /`, `GET /:id`, `POST /:id/counter`, `POST /:id/accept` | `requireAuth` | `farmer`, `buyer` (or endpoint-specific) | Only participating `buyerId` or `farmerId`; atomic stock reserve on accept |
| `/api/orders` | `GET /`, `GET /:id`, `POST /:id/cancel`, `PATCH /:id/contact-consent`, `PUT /:id/collection`, `POST /:id/collection/confirm`, `PATCH /:id/status` (farmer), `PATCH /:id/payment` (farmer) | `requireAuth` | `farmer`, `buyer` (or `farmer`-only) | Only participating `buyerId` or `farmerId`; phone masked unless consented |
| `/api/messages` | `GET /conversations`, `GET /conversation/:id`, `PATCH /conversation/:id/read`, `POST /` | `requireAuth` | `requireRole("farmer", "buyer")` | Only request/order parties; `messageSendLimiter` on `POST` |
| `/api/notifications` | `POST /sms-webhook` | Public webhook | None | Verifies `x-sms-webhook-secret` / provider signature |
| `/api/notifications` | `GET /`, `GET /unread-count`, `GET /sms-status`, `PATCH /read-all`, `PATCH /:id/read` | `requireAuth` | `requireRole("farmer", "buyer")` | Strictly `userId === req.user._id` |
| `/api/ai` | `POST /chat`, `GET /conversations`, `GET /conversations/:id`, `DELETE /conversations/:id` | `requireAuth` | Any authenticated valid role | `aiChatLimiter` + daily quota; strictly `userId === req.user._id` |
| `/api/weather` | `GET /`, `GET /current`, `GET /forecast` | `requireAuth` | `requireRole("farmer")` | `weatherLimiter`; uses farmer's own saved farms |

---

## 4. Performance & Accessibility Check

- **Bundle Optimization (`npm run build`):**
  - *Before Step 14A code splitting:* Main JS chunk `881.73 kB` (`219.94 kB` gzip) with Vite `> 500 kB` chunk warning.
  - *After `React.lazy` route splitting + `manualChunks` (`react-vendor`, `icons`):* **0 chunk size warnings!** Main entry chunk `460.42 kB` (`123.60 kB` gzip), `react-vendor` `52.65 kB` (`18.53 kB` gzip), `icons` `35.37 kB` (`7.55 kB` gzip), `AiAssistantPage` (including bundled offline FAQ) `140.21 kB` (`34.93 kB` gzip), CSS `34.52 kB` (`6.87 kB` gzip), and individual portal pages `0.3–15.9 kB`. Precache: `68 entries (941.36 KiB)`.
- **Mobile Lighthouse Audit (`http://localhost:4173/`, `--form-factor=mobile`):**
  - Landing Page (`/`): **Performance: 97**, **Accessibility: 100**, **Best Practices: 100**, **SEO: 100** (improved SEO from `82 -> 100` by adding `<meta name="description">` in `index.html` and `frontend/public/robots.txt`).
  - *Note:* Auth-protected routes (`/farmer/dashboard`, `/buyer/marketplace`) redirect unauthenticated Lighthouse CLI visits back to `/`, so authenticated pages were verified via live browser network/DOM checks rather than standalone Lighthouse CLI runs.
- **Mobile 360px & Accessibility Verification (`http://localhost:4173`):**
  - Checked at `360x780` across `/`, `/buyer/auth`, `/farmer/auth`, `/farmer/dashboard`, `/farmer/crops`, `/farmer/weather`, `/farmer/ai`, `/buyer/dashboard`, and `/buyer/marketplace`: **0 horizontal scroll (`horizScrollDelta: 0`), `wideItems: []`, `smallButtonsCount: 0`**.
  - Keyboard `Tab` cycled logically through all interactive landing/header controls (`English`, `తెలుగు`, `हिन्दी`, `I am a Farmer`, `I am a Buyer`, connection/low-data controls).
  - Image `alt` audit across JSX source and live DOM: **100% of `<img />` and `<SmartImage />` tags include non-empty `alt` text**.
  - Color contrast: Lighthouse Accessibility score on `/` was **100/100** using the green/white palette (`#166534` / dark green primary with crisp light backgrounds).

---

## 5. Code Cleanup

- Removed 6 unused `.gitkeep` files (`backend/routes/.gitkeep`, `backend/middleware/.gitkeep`, `backend/utils/.gitkeep`, `frontend/src/components/.gitkeep`, `frontend/src/layouts/.gitkeep`, `frontend/src/pages/.gitkeep`).
- Scanned all frontend and backend application files for stray `console.log`/`console.debug`/`console.warn`/`TODO`: **0 debug logs in application code** (only intentional startup logs in `server.js`/`db.js`, webhook/cron error `console.error` handlers, and structured `JSDoc` comments remain).
- Linter check: No ESLint configuration/dependency is present in `frontend` or `backend` `package.json`.
- Updated root [package.json](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/package.json) with `"dev"`, `"build"`, `"start"`, `"preview"`, and `"test"` alongside existing `dev:backend`, `dev:frontend`, and `install:all`.

---

## 6. Bugs Found and Fixed

1. **HTTP 403 CORS Failure on Vite Preview Login (`Origin: http://localhost:4173/`)**
   - *Symptom:* After tightening CORS to `FRONTEND_URL`, `POST http://localhost:4173/api/auth/login` in the browser returned `403 {"error":"Origin not allowed by CORS policy."}` because `.env` only had `FRONTEND_URL=http://localhost:5173` and requests sent a trailing slash (`http://localhost:4173/`).
   - *Fix:* Updated `backend/server.js` to merge comma-separated `CORS_ORIGINS` and `FRONTEND_URL`, normalize trailing slashes on both allow-list entries and incoming `Origin` headers, and include local `localhost`/`127.0.0.1` ports (`5173`/`4173`) in non-production while enforcing strict allow-list matching (and rejecting `*` / untrusted origins with `403`).
   - *Re-verified:* Browser Farmer & Buyer login succeeded at `http://localhost:4173`; untrusted origin (`https://evil-attacker.example`) remained blocked with `403` in `test:step14a`.

2. **Mobile 360px Card Text Clipping on Buyer Dashboard & Weather Grid**
   - *Symptom:* On `360px` width, `"Wholesaler"` clipped slightly inside its 3-column summary row (`grid-cols-3`) on `/buyer/dashboard`.
   - *Fix:* Changed summary grids in [BuyerDashboardPage.jsx](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/frontend/src/pages/BuyerDashboardPage.jsx) and [FarmerWeatherPage.jsx](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/frontend/src/pages/FarmerWeatherPage.jsx) to `grid-cols-1 gap-3 sm:grid-cols-3` with `min-w-0 break-words`.
   - *Re-verified:* Re-checked `/buyer/dashboard` and `/farmer/weather` at `360x780` (`horizScrollDelta: 0`, `"Wholesaler"` fits cleanly inside card boundaries).

3. **Missing Weak-Secret Startup Validation, NoSQL Sanitization & Production Error Handler**
   - *Symptom:* `server.js` lacked `sanitizeNoSqlInput`, a startup strong `JWT_SECRET` check, and a central production error handler hiding stack traces.
   - *Fix:* Added [securityMiddleware.js](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/backend/middleware/securityMiddleware.js), `validateJwtSecretConfig()` in [authMiddleware.js](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/backend/middleware/authMiddleware.js), and wired both plus `express.json({ limit: "256kb" })` in [server.js](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/backend/server.js).
   - *Re-verified:* All 5 checks passed in `test:step14a`.

4. **Frontend Monolithic Bundle (`881.73 kB`) & Missing SEO Tags**
   - *Symptom:* `vite build` warned about chunk `> 500 kB`, and initial Lighthouse SEO scored `82` (`meta-description`, `robots-txt`).
   - *Fix:* Added route-level `React.lazy` + `<Suspense>` in [App.jsx](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/frontend/src/App.jsx), `manualChunks` in [vite.config.js](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/frontend/vite.config.js), `<meta name="description">` in [index.html](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/frontend/index.html), and [robots.txt](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/frontend/public/robots.txt).
   - *Re-verified:* Main chunk reduced to `460.42 kB` (`123.60 kB` gzip) with 0 warnings; mobile Lighthouse scored **97 / 100 / 100 / 100**.

---

## 7. Known Issues Not Fixed

1. **Seeded Legacy Listing Missing Image File (`/uploads/sample-test.jpg` HTTP 404):** Pre-existing seeded `"Sona Masoori Rice"` listings in local `farmguard_ai` MongoDB reference `/uploads/sample-test.jpg`, which returns `404` because no physical file exists for that seed record (does not affect real farmer uploads).
2. **`/buyer/dashboard` Long Location Ellipsis at 360px:** `"Hyderabad"` displays with clean ellipsis truncation (`"Hyderab..."`) on the middle summary card (`truncate`) inside `/buyer/dashboard` at `360px` width when horizontal padding combines with container spacing; no horizontal page overflow occurs.

---

## 8. Known Limitations

- **No Git Repository Yet:** No `.git` directory exists in the workspace, so git commit history could not be scanned for historical secrets.
- **No ESLint Configured:** Neither `frontend` nor `backend` includes ESLint/Prettier tooling.
- **Sandbox Browser Constraints:** The automated browser worker does not support `Slow 3G` throttling or `page.setOffline` toggling for live offline FAQ/PWA state switching inside Step 14A, nor direct script evaluation of `localStorage`/`IndexedDB` internals.
- **SMS & IVR Remain Unconfigured / Unimplemented:** `SMS_PROVIDER=none` sends zero real SMS messages, `backend/services/ivr/` is a placeholder only, and `frontend/src/data/offlineFaq.json` awaits domain & native Telugu/Hindi review per [FAQ_REVIEW.md](file:///c:/Users/vvija/OneDrive/Desktop/farmguardAI/FAQ_REVIEW.md).
- **Lighthouse Protected-Route Scope:** Mobile Lighthouse CLI scored the public Landing Page (`97/100/100/100`); authenticated routes (`/farmer/dashboard`, `/buyer/marketplace`) were audited via live browser network and DOM layout verification instead.
