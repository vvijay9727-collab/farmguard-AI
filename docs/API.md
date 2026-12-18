# FarmGuard AI – API Documentation

Base URL (local development): `http://localhost:5000/api`

FarmGuard AI enforces a strict **two-role** model: `"farmer"` and `"buyer"` only.

---

## Health Check

### `GET /api/health`
Returns server status and live MongoDB connection state.

---

## Authentication (`/api/auth`)

### `POST /api/auth/register`
Registers a new **farmer** or **buyer**. Rejects any other `role` value (such as `"admin"`).

- **Body:** `{ name, mobile, email?, password, role: "farmer" | "buyer", preferredLanguage?: "en" | "te" | "hi", location, buyerType? }`
- **Response (`201`):** `{ token, user }`

### `POST /api/auth/login`
Authenticates an existing user with rate limiting (`20` requests per `15` minutes).

- **Body:** `{ mobile, password, role?: "farmer" | "buyer" }`
- **Response (`200`):** `{ token, user }`

### `GET /api/auth/me`
Returns the currently authenticated user profile.

- **Headers:** `Authorization: Bearer <token>`
- **Response (`200`):** `{ user }`

### `PUT /api/auth/update-profile` (and `PATCH /api/auth/update-profile`)
Updates allowed profile fields (`name`, `location`, `preferredLanguage`, `email`, `buyerType`, `profileDetails`). Role changes are rejected.

- **Headers:** `Authorization: Bearer <token>`
- **Response (`200`):** `{ user }`

### `GET /api/auth/farmer-access` / `GET /api/auth/buyer-access`
Role-protected verification endpoints requiring `role === "farmer"` or `role === "buyer"` respectively.

---

## Farms (`/api/farms`) — Farmer Only

Requires `Authorization: Bearer <token>` with `role === "farmer"`.

- `POST /api/farms` – Create a farm (`farmName`, `location`, `area > 0`, `areaUnit: "acre" | "hectare"`).
- `GET /api/farms` – List only the logged-in farmer's farms.
- `GET /api/farms/:id` – Get one farm owned by the farmer (`403` / `404` otherwise).
- `PUT /api/farms/:id` / `PATCH /api/farms/:id` – Update farm details.
- `DELETE /api/farms/:id` – Delete a farm (blocked with `409` if crops are still linked to it).

---

## Crops (`/api/crops`) — Farmer Only

Requires `Authorization: Bearer <token>` with `role === "farmer"`.

- `POST /api/crops` – Create a crop (`cropName`, `variety?`, `farmId?`, `plantingDate`, `expectedHarvestDate` after planting date, `status?: "growing" | "harvested"`, `notes?`).
- `GET /api/crops` – List only the logged-in farmer's crops.
- `GET /api/crops/:id` – Get one crop owned by the farmer (`403` / `404` otherwise).
- `PUT /api/crops/:id` / `PATCH /api/crops/:id` – Update crop details.
- `DELETE /api/crops/:id` – Delete a crop.

---

## Farmer Products (`/api/products`) — Farmer Only

Requires `Authorization: Bearer <token>` with `role === "farmer"`.

- `POST /api/products` – Create a product listing (`multipart/form-data`, up to `5` JPG/PNG/WEBP images <= `2 MB` each). Optionally prefills `productName` & `harvestDate` from `cropId`.
- `GET /api/products` – List the logged-in farmer's products and summary (`totalCount`, `availableCount`, `availableQuantityByUnit`).
- `GET /api/products/:id` – Get one product owned by the farmer (`403` / `404` otherwise).
- `PUT /api/products/:id` / `PATCH /api/products/:id` – Edit product details and images (`existingImages` + new uploads, max `5`).
- `PATCH /api/products/:id/quantity` – Update available quantity (`> 0`).
- `PATCH /api/products/:id/price` – Update farmer-controlled `pricePerUnit` (`> 0`).
- `PATCH /api/products/:id/availability` – Set `available`, `unavailable`, or `sold_out`.
- `DELETE /api/products/:id` – Delete listing and its uploaded image files.

---

## Buyer Marketplace (`/api/marketplace`) — Buyer Only

Requires `Authorization: Bearer <token>` with `role === "buyer"`. Never returns farmer phone number, email, or password hash.

- `GET /api/marketplace/products` – List available products (`availability: "available"`, `quantity > 0`) with lightweight card fields and pagination (`page`, `limit` 1–30 default 12, `totalItems`, `totalPages`). Supports `search`, `category`, `location`, `minPrice`, `maxPrice`, `minQuantity`, `sort` (`lowestPrice`, `highestPrice`, `newest`).
- `GET /api/marketplace/products/:id` – Full product details plus farmer's public info (`name`, `location`, `activeListingsCount`).
- `GET /api/marketplace/compare?ids=a,b,c` – Side-by-side comparison for `2` to `3` available products.

---

## Purchase Requests (`/api/requests`) — Farmer & Buyer Direct

Requires `Authorization: Bearer <token>`. No middleman or admin approval; no phone/email exposed.

- `POST /api/requests` *(Buyer only)* – Send purchase request (`productId`, `quantity`, `proposedPrice`, `message?`).
- `GET /api/requests` – List only caller's requests (`?status=` or `?negotiating=true`).
- `GET /api/requests/:id` – View request and offer history (`403`/`404` otherwise).
- `POST /api/requests/:id/counter` – Append counter-offer (`pricePerUnit`, `quantity`, `message?`).
- `POST /api/requests/:id/accept` – Accept the other party's latest offer; atomically reserves stock and creates an Order.
- `POST /api/requests/:id/reject` *(Farmer only)* – Reject open request (`reason?`).
- `POST /api/requests/:id/cancel` *(Buyer only)* – Cancel open request.

---

## Orders (`/api/orders`) — Direct Farmer-to-Buyer

Requires `Authorization: Bearer <token>`. Payment is offline/direct between buyer and farmer.

- `GET /api/orders` – List only caller's orders (`?status=`).
- `GET /api/orders/:id` – View order details (`403`/`404` otherwise).
- `PATCH /api/orders/:id/status` *(Farmer only)* – Move status forward (`accepted` -> `collection_scheduled` -> `ready_for_pickup` -> `in_transit` -> `completed`).
- `POST /api/orders/:id/cancel` – Cancel before `completed`; restores product stock once.
- `PATCH /api/orders/:id/payment` *(Farmer only)* – Mark offline payment as `marked_paid_by_farmer` (not platform-verified).
- `PATCH /api/orders/:id/contact-consent` – Toggle `{ sharePhone: boolean }` for this order only; phone number stays hidden without owner consent.
- `PUT /api/orders/:id/collection` – Propose or edit collection/delivery details (`method`: `buyer_pickup | farmer_delivery | other`, `scheduledAt`, `place`, `notes`).
- `POST /api/orders/:id/collection/confirm` – Confirm the other party's proposed collection details and advance `accepted` orders to `collection_scheduled`.

---

## Direct Messages (`/api/messages`) — Farmer & Buyer

Requires `Authorization: Bearer <token>`. Rate-limited (`30` sends/minute/user).

- `GET /api/messages/conversations` – List caller's conversations with last message, unread count, and `totalUnreadCount`.
- `GET /api/messages/conversation/:id?page=1&limit=30` – Paginated messages (oldest first) for a `purchaseRequestId` or `orderId`.
- `PATCH /api/messages/conversation/:id/read` – Mark unread incoming messages in that conversation as read.
- `POST /api/messages` – Send sanitized message (`purchaseRequestId` or `orderId`, `content` 1–1000 chars); server determines receiver.

---

## Notifications & SMS Status (`/api/notifications`) — Farmer & Buyer

Requires `Authorization: Bearer <token>` (except provider delivery webhook). Never exposes another user's notifications.

- `GET /api/notifications?page=1&limit=15&unreadOnly=false` – Paginated notifications newest first + `unreadCount`.
- `GET /api/notifications/unread-count` – Lightweight `{ unreadCount }`.
- `GET /api/notifications/sms-status` – Returns `{ smsProvider, smsConfigured }`.
- `PATCH /api/notifications/:id/read` – Mark one notification owned by the caller as read.
- `PATCH /api/notifications/read-all` – Mark all unread notifications for the caller as read.
- `POST /api/notifications/sms-webhook` – Delivery receipt callback skeleton (`delivered` status may ONLY be set here).

---

## AI Farming Assistant (`/api/ai`) — Farmer & Buyer

Requires `Authorization: Bearer <token>`. Own conversations only. Rate-limited (`20` requests/min/user + `AI_DAILY_LIMIT`/day/user).

- `POST /api/ai/chat` – Send `{ message, language, conversationId?, inputMethod? }`. Loads last 10 owned messages as context, calls Gemini with simple-language safety instructions, saves question and answer on success, and returns `{ conversationId, answer, language }`. Returns honest `{ error, errorCode }` on failure without saving fake answers.
- `GET /api/ai/conversations?page=1&limit=15` – Paginated list of caller's conversations (`title`, `language`, `messageCount`, `lastUpdated`).
- `GET /api/ai/conversations/:id` – Messages of one conversation owned by caller (`403` for other users' IDs).
- `DELETE /api/ai/conversations/:id` – Delete a conversation owned by caller (`403` for other users' IDs).

---

## Farm Weather & Forecast Alerts (`/api/weather`) — Farmer Only

Requires `Authorization: Bearer <token>` with role `"farmer"` (`403` for buyers). Rate-limited (`30` requests/min/user). Never leaks `WEATHER_API_KEY` and never fabricates data.

- `GET /api/weather?farmId=...&refresh=false` – Combined current metric weather, 5-day forecast summary, forecast warnings (`heavy_rain`, `high_temperature`, `low_temperature`, `strong_wind`), rule-based farming suggestions, official alerts (if any), `fetchedAt`, `locationName`, `source`, and `stale` flag.
- `GET /api/weather/current?farmId=...` – Current metric weather snapshot.
- `GET /api/weather/forecast?farmId=...` – Next 5 days summary + forecast warnings + rule-based suggestions.

