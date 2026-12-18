# FarmGuard AI – Beginner-Friendly Implementation Plan

> **Current Workspace Status:** Project scaffold (Section 16 structure, Express `/api/health`, Vite + React + Tailwind + Lucide) and **Steps 1 & 2** (UI foundation, Telugu/Hindi/English translations, `LanguageContext`, `useTranslation`, language switcher, reusable components, and landing page) are **COMPLETED**. Step 3 (Authentication) has **not** started yet.

This plan breaks **FarmGuard AI** into **19 small, manageable phases** following the exact two-role development order in **Section 18** of `PROJECT_SPEC.md.txt` (**Farmer** and **Buyer** only — no admin role). Each phase builds on the previous one, lists the exact files to create, and gives simple steps so you can test each piece before moving forward.

---

## Project Folder Structure (Overview)

We will organize the project into two main folders, matching Section 16 of the spec:

```text
farmguardAI/
├── frontend/                  # React + Tailwind CSS web app (what users see)
│   ├── public/                # PWA manifest, icons, service worker
│   └── src/
│       ├── assets/            # Illustrations, logos, static images
│       ├── components/        # Reusable buttons, cards, inputs, modals
│       ├── context/           # Shared state (language, logged-in user, offline status)
│       ├── hooks/             # Custom hooks (voice recognition, online/offline sync)
│       ├── layouts/           # Farmer and Buyer page shells
│       ├── pages/             # Full screens (Home, Dashboards, Marketplace, AI Chat)
│       ├── services/          # API calls, IndexedDB storage, offline queue
│       ├── translations/      # English, Telugu, and Hindi text files
│       ├── App.jsx            # Main router and app entry
│       └── main.jsx
├── backend/                   # Node.js + Express REST API (server & database logic)
│   ├── config/                # Database, environment, and upload settings
│   ├── controllers/           # Request handlers for each feature
│   ├── middleware/            # Login verification, role checks, rate limits, file upload rules
│   ├── models/                # MongoDB Mongoose schemas (9 core models)
│   ├── routes/                # API URL endpoints
│   ├── services/              # Gemini AI, Weather API, SMS-ready & IVR-ready helpers
│   ├── utils/                 # Helper functions and validation
│   ├── .env.example           # Template for secret API keys
│   └── server.js              # Express app startup file
├── docs/                      # API documentation & deployment guide
├── .env.example               # Root environment reference
├── package.json               # Root scripts to run frontend & backend easily
└── README.md                  # Setup and usage instructions
```

> **Note on Phases 1–10 vs. Phase 11:** Following Section 18's exact order, Phases 1–10 focus on building the clean UI, dashboards, and Express API endpoints (using temporary in-memory/local data where needed so you can test screens immediately), and **Phase 11** connects everything permanently to **MongoDB** with full Mongoose models and safeguards. Ordinary farmer-to-buyer transactions are always direct, with no mandatory administrator approval or intermediaries. No IoT features will be added anywhere (per Section 19).

---

## Phase 1: Build the Simple Farmer-Friendly UI & Project Setup — ✅ COMPLETED
*(Spec Section 18, Step 1 & Section 3)*

**Goal:** Set up the React + Tailwind CSS frontend project and build a welcoming, mobile-first design system with large buttons, natural green/white colors, high contrast, and simple icons that anyone can use comfortably.

### Files Created
- `frontend/package.json` – Frontend dependencies (`react`, `react-dom`, `tailwindcss`, `@tailwindcss/vite`, `lucide-react`).
- `frontend/vite.config.js` – Vite + React + Tailwind v4 configuration and `/api` proxy.
- `frontend/index.html` – Mobile-first viewport and readable page setup.
- `frontend/src/index.css` – Tailwind CSS entry.
- `frontend/src/components/BigButton.jsx` – Large, rounded, high-contrast button component.
- `frontend/src/components/ActionCard.jsx` – Simple clickable card with icon, title, description, and action cue.
- `frontend/src/components/Navbar.jsx` – Minimal top bar with app logo, language switcher, and home button.
- `frontend/src/layouts/MainLayout.jsx` – Clean responsive wrapper for mobile and desktop screens.
- `frontend/src/pages/LandingPage.jsx` – Friendly home screen introducing FarmGuard AI with two clear paths: **"I am a Farmer"** and **"I am a Buyer"**. *(Note: an earlier admin button reference in `LandingPage.jsx` and `App.jsx` will be removed in a small cleanup before Step 3).*
- `frontend/src/App.jsx` & `frontend/src/main.jsx` – App shell and entry point.

### How You Can Test It
1. Open a terminal in `frontend/` and run `npm install` then `npm run dev`.
2. Open the local URL shown (usually `http://localhost:5173`) in your browser.
3. Resize the browser window to a phone width (or use browser DevTools mobile view) and check that buttons are big, text is easy to read, colors are green/white with strong contrast, and there are no cramped menus.

---

## Phase 2: Implement Telugu, Hindi, and English Support — ✅ COMPLETED
*(Spec Section 18, Step 2 & Section 4)*

**Goal:** Make every label, button, heading, and error message switch smoothly between **English**, **Telugu (తెలుగు)**, and **Hindi (हिन्दी)**, and remember the user's choice.

### Files Created
- `frontend/src/translations/en.js` – Real UI text in simple English.
- `frontend/src/translations/te.js` – Real UI text in simple, everyday Telugu.
- `frontend/src/translations/hi.js` – Real UI text in simple, everyday Hindi.
- `frontend/src/translations/index.js` – Helper to load the chosen language safely (with fallback).
- `frontend/src/context/LanguageContext.jsx` – Stores the active language, saves it in browser storage, and provides a `t("key")` function.
- `frontend/src/hooks/useTranslation.js` – Hook exposing `{ t, language, setLanguage, languages }`.
- `frontend/src/components/LanguageSelector.jsx` – Large, clear language switcher (`English | తెలుగు | हिन्दी`) usable anywhere inside the app.

### How You Can Test It
1. Open the app and click the **Language Selector** at the top of the page.
2. Switch from **English** to **తెలుగు** and then to **हिन्दी**.
3. Confirm that every heading, button, and description on the home screen updates immediately.
4. Refresh the browser page and verify that your selected language stays active.

---

## Phase 3: Implement Two-Role Authentication (Farmer and Buyer)
*(Spec Section 18, Step 3 & Section 14)*

**Goal:** Build separate registration and login flows for **Farmers** and **Buyers** only using password hashing (`bcrypt`) and login tokens (`JWT`), ensuring a user in one role cannot open the other role's private dashboard.

### Files to Create
**Backend:**
- `backend/package.json` – Add auth dependencies (`bcryptjs`, `jsonwebtoken`, `express-rate-limit`).
- `backend/middleware/authMiddleware.js` – Verifies JWT token and enforces two-role authorization (`"farmer"` and `"buyer"` only).
- `backend/controllers/authController.js` – Handles register, login, profile read/update, and preferred language update (initially using an in-memory user store until MongoDB is wired in Phase 11).
- `backend/routes/authRoutes.js` – `/api/auth/register`, `/api/auth/login`, `/api/auth/me` endpoints.

**Frontend:**
- `frontend/src/services/api.js` – Base HTTP helper that attaches the JWT token to requests and handles server errors cleanly.
- `frontend/src/context/AuthContext.jsx` – Stores logged-in user, token, login/logout functions, and syncs preferred language.
- `frontend/src/components/ProtectedRoute.jsx` – Blocks unauthorized users and redirects them if they try to open the other role's URL.
- `frontend/src/pages/FarmerAuthPage.jsx` – Simple Farmer registration/login form (name, mobile number, location, language, password).
- `frontend/src/pages/BuyerAuthPage.jsx` – Buyer registration/login form (full name, mobile number, optional email, location, buyer type: individual/retailer/wholesaler/restaurant/business, language, password).

### How You Can Test It
1. Start the backend (`npm run dev` inside `backend/`) and frontend (`npm run dev` inside `frontend/`).
2. Register a **Farmer** account in Telugu and verify you land on the Farmer area.
3. Try manually typing the `/buyer/dashboard` URL in the browser address bar — verify access is blocked/redirected.
4. Log out, register a **Buyer** account (e.g., Wholesaler), and verify you land on the Buyer area (and cannot open `/farmer/dashboard`).
5. Check all login/error messages in Telugu, Hindi, and English.

---

## Phase 4: Build the Farmer Dashboard
*(Spec Section 18, Step 4 & Section 7)*

**Goal:** Create a dedicated, easy-to-navigate Farmer Dashboard with large cards and simple icons — highlighting **Talk to AI Assistant** and **Sell My Products**.

### Files to Create
- `frontend/src/layouts/FarmerLayout.jsx` – Farmer navigation shell with big home button, language switch, and logout.
- `frontend/src/components/SummaryTile.jsx` – Simple stat card (for available product quantity, pending buyer requests, accepted orders).
- `frontend/src/pages/FarmerDashboard.jsx` – Displays welcome message, farmer name, preferred language, weather summary placeholder (wired to real weather in Phase 15), and 8 big action cards:
  1. Talk to AI Assistant (prominent)
  2. My Crops
  3. Sell My Products (prominent)
  4. Buyer Requests
  5. My Orders
  6. Weather
  7. Notifications
  8. My Profile
- `frontend/src/pages/FarmerProfilePage.jsx` – View/edit farmer name, location, and preferred language.

### How You Can Test It
1. Log in as a **Farmer**.
2. Verify the dashboard shows your name, preferred language, and large clickable cards for all 8 actions.
3. Confirm that **Talk to AI Assistant** and **Sell My Products** stand out clearly at the top.
4. Switch between English, Telugu, and Hindi and verify every card title and label translates properly.

---

## Phase 5: Build the Buyer Dashboard
*(Spec Section 18, Step 5 & Section 9G)*

**Goal:** Create a separate, clean Buyer Dashboard focused on finding products, contacting farmers directly, negotiating prices, and tracking orders.

### Files to Create
- `frontend/src/layouts/BuyerLayout.jsx` – Buyer navigation shell.
- `frontend/src/pages/BuyerDashboard.jsx` – Dedicated Buyer Dashboard featuring the 9 required sections/links:
  1. Marketplace
  2. Search Products
  3. My Purchase Requests
  4. Price Negotiations
  5. My Orders
  6. Messages
  7. Notifications
  8. Profile
  9. Logout
- `frontend/src/pages/BuyerProfilePage.jsx` – View/edit buyer details, buyer type, location, and preferred language.

### How You Can Test It
1. Log in as a **Buyer**.
2. Confirm the Buyer Dashboard looks distinct from the Farmer Dashboard (no AI farming assistant or "Sell My Products" clutter).
3. Click through the navigation links (Profile, Logout, placeholder sections) and verify smooth navigation in all 3 languages.

---

## Phase 6: Implement Farmer Product Listings & Image Uploads
*(Spec Section 18, Step 6 & Section 9A)*

**Goal:** Allow farmers to add, photo-upload, price, edit, pause, and delete their agricultural products for sale while keeping full control over their prices.

### Files to Create
**Backend:**
- `backend/middleware/uploadMiddleware.js` – Validates image file types (JPG/PNG/WebP) and file size limits safely using `multer`.
- `backend/controllers/productController.js` – Create, list, update quantity/price, toggle availability, and delete farmer products (verifies that only the owning farmer can edit/delete).
- `backend/routes/productRoutes.js` – `/api/products` endpoints.

**Frontend:**
- `frontend/src/utils/imageCompressor.js` – Compresses product photos in the browser before upload (saves farmer mobile data).
- `frontend/src/pages/SellProductsPage.jsx` – Farmer's "My Listed Products" page with quick edit for price/quantity, "Mark Unavailable", and delete buttons.
- `frontend/src/pages/AddProductPage.jsx` – Simple step-by-step form: crop/product name, variety, photo upload, quantity + unit (`kg`, `quintal`, `tonne`), price per unit, quality/grade, harvest date, farm location, short description, and Publish button.

### How You Can Test It
1. Log in as a **Farmer** and click **Sell My Products**.
2. Add a product (e.g., *Paddy Rice, 50 quintals, ₹2,300/quintal, Andhra Pradesh, December 2026*) with a photo.
3. Edit the price or quantity, mark it unavailable, then mark it available again.
4. Verify a different farmer or buyer cannot edit or delete this product.

---

## Phase 7: Implement the Buyer Marketplace
*(Spec Section 18, Step 7 & Section 9C)*

**Goal:** Build the public/buyer-facing agricultural marketplace where buyers can browse real farmer listings, search, filter, sort, view full product details, and compare offers from different farmers side by side.

### Files to Create
- `frontend/src/components/ProductCard.jsx` – Clean card showing product image, name, farmer's selling price, available quantity, quality/grade, location, harvest date, farmer name, and availability badge.
- `frontend/src/components/MarketplaceFilters.jsx` – Search bar (by crop name) + filters (location, price range, minimum quantity, category) + sort dropdown (lowest price, highest price, newest).
- `frontend/src/pages/MarketplacePage.jsx` – Responsive grid of products with pagination (loads batches cleanly for slow networks).
- `frontend/src/pages/ProductDetailsPage.jsx` – Full product page with farmer info (protecting private phone number unless consented), description, and "Send Purchase Request" button.
- `frontend/src/pages/CompareProductsPage.jsx` – Side-by-side comparison of 2–3 selected listings (price, quantity, grade, location, harvest date).

### How You Can Test It
1. Log in as a **Buyer** and open **Marketplace**.
2. Verify the Paddy Rice listing created in Phase 6 appears immediately with accurate price and quantity.
3. Test searching by crop name, filtering by location/price, and sorting by lowest/highest price.
4. Select two products and open **Compare Products** to view them side by side.

---

## Phase 8: Implement Direct Purchase Requests
*(Spec Section 18, Step 8 & Section 9D–E)*

**Goal:** Enable buyers to send purchase requests directly to farmers (with requested quantity, optional proposed price, and message) and let farmers accept or reject them directly.

### Files to Create
**Backend:**
- `backend/controllers/purchaseRequestController.js` – Create purchase request (validates requested quantity does not exceed available product stock), list requests for farmer/buyer, and accept/reject/counter requests.
- `backend/routes/purchaseRequestRoutes.js` – `/api/requests` endpoints.

**Frontend:**
- `frontend/src/components/PurchaseRequestModal.jsx` – Simple form on a product page for a buyer to enter quantity, proposed price, and optional message.
- `frontend/src/pages/FarmerRequestsPage.jsx` – Shows incoming buyer requests with **Accept**, **Reject**, and **Negotiate** buttons.
- `frontend/src/pages/BuyerRequestsPage.jsx` – Shows sent requests and their live status (`Pending`, `Offer Received`, `Negotiation`, `Accepted`, `Rejected`).

### How You Can Test It
1. As a **Buyer**, open a product and submit a purchase request for e.g. `10 quintals`.
2. Try requesting more than the available quantity (e.g. `999 quintals`) — verify the app blocks it with a clear message.
3. Log in as the **Farmer**, open **Buyer Requests**, and view the incoming request.
4. Click **Accept** or **Reject** and confirm the Buyer sees the updated status.

---

## Phase 9: Implement Direct Messaging & Price Negotiation
*(Spec Section 18, Step 9 & Section 9D)*

**Goal:** Let farmers and buyers communicate and negotiate prices directly inside the app while keeping private phone numbers hidden unless a user explicitly consents to share contact info.

### Files to Create
**Backend:**
- `backend/controllers/messageController.js` – Send/fetch messages tied to a purchase request or order, submit/accept counteroffers, and enforce contact-privacy rules.
- `backend/routes/messageRoutes.js` – `/api/messages` endpoints.

**Frontend:**
- `frontend/src/components/NegotiationBox.jsx` – Displays current offered price, lets farmer or buyer propose a counteroffer price, and shows "Accept Offer" / "Decline Offer" buttons.
- `frontend/src/components/ChatThread.jsx` – Simple direct chat box between the buyer and farmer for a specific request/order, plus an optional consent toggle to share phone number when both agree.
- `frontend/src/pages/MessagesPage.jsx` – Inbox listing all active buyer-farmer conversations and price negotiations.

### How You Can Test It
1. As a **Buyer**, send a purchase request with a slightly lower proposed price.
2. Log in as the **Farmer**, open the conversation, and send a counteroffer price + chat message.
3. Log back in as the **Buyer**, accept the counteroffer, and confirm both sides see the agreed price.
4. Check that neither user's private mobile number is exposed automatically on the marketplace card or chat unless explicitly shared.

---

## Phase 10: Implement Order Management & Direct Collection Workflow
*(Spec Section 18, Step 10 & Section 9E–F)*

**Goal:** Convert accepted requests into confirmed orders with direct pickup/delivery coordination, full status tracking, and honest offline/direct payment status (no fake online payments or overselling).

### Files to Create
**Backend:**
- `backend/controllers/orderController.js` – Confirms orders without duplicates, reduces available product quantity atomically to prevent overselling, updates collection/delivery details and order statuses (`Accepted`, `Collection Scheduled`, `Ready for Pickup`, `In Transit`, `Completed`, `Cancelled`), and records agreed payment method/status (`Offline / Direct Payment Pending` or `Confirmed`).
- `backend/routes/orderRoutes.js` – `/api/orders` endpoints.

**Frontend:**
- `frontend/src/components/OrderStatusStepper.jsx` – Visual, easy-to-read step progress bar showing where the order is (`Accepted` → `Collection Scheduled` → `Ready for Pickup` → `In Transit` → `Completed`).
- `frontend/src/pages/FarmerOrdersPage.jsx` – Farmer's order list to schedule pickup/delivery, update order status, and mark direct payment received.
- `frontend/src/pages/BuyerOrdersPage.jsx` – Buyer's order tracking page showing agreed price, total amount, collection details, and honest payment status.

### How You Can Test It
1. Accept a purchase request and confirm the order from both sides.
2. Verify the product's available quantity drops automatically (e.g., 50 quintals minus 10 = 40 remaining) and trying to double-confirm the same request does not create two orders.
3. Update the order status step-by-step from `Accepted` to `Collection Scheduled` → `Ready for Pickup` → `Completed` and check it reflects on both Farmer and Buyer order pages.

---

## Phase 11: Implement MongoDB & Mongoose Integration
*(Spec Section 18, Step 11 & Section 15)*

**Goal:** Connect the Express backend to a real **MongoDB** database and create all **9 Mongoose models** with proper references, validation, and atomic safeguards against overselling and duplicate orders.

### Files to Create
- `backend/config/db.js` – Connects to MongoDB using `MONGO_URI` from `.env` with clean startup error logging (already scaffolded; verify indexes/options).
- `backend/models/User.js` – Users (name, mobile, email, passwordHash, `role` enum of `["farmer", "buyer"]` only, preferredLanguage, location, buyerType/profile details).
- `backend/models/Farm.js` – Farms (farmerId, farmArea, farmLocation, cropRefs).
- `backend/models/Crop.js` – Crops (farmerId, cropName, variety, plantingDate, harvestDate).
- `backend/models/Product.js` – Products (farmerId, cropId optional, productName, variety, description, images, quantity, unit, price, quality, harvestDate, location, availability).
- `backend/models/PurchaseRequest.js` – PurchaseRequests (buyerId, farmerId, productId, requestedQuantity, proposedPrice, counterPrice, message, requestStatus).
- `backend/models/Order.js` – Orders (farmerId, buyerId, productId, requestId unique index to prevent duplicates, quantity, agreedPrice, totalAmount, paymentStatus, collectionDetails, orderStatus).
- `backend/models/Message.js` – Messages (senderId, receiverId, requestOrOrderId, content, timestamp).
- `backend/models/Notification.js` – Notifications (userId, type, message, language, readStatus).
- `backend/models/ChatHistory.js` – ChatHistory (userId, question, aiAnswer, language, inputMethod, timestamp).
- **Update** `backend/controllers/*.js` – Replace all temporary in-memory storage from Phases 3–10 with real Mongoose queries and atomic stock updates (`$gte` quantity check on order confirmation).

### How You Can Test It
1. Add your `MONGO_URI` (local MongoDB or MongoDB Atlas) to `backend/.env` and start the backend.
2. Register a Farmer, add a Product, register a Buyer, and place a Purchase Request + Order.
3. **Restart the backend server**, refresh the browser, and verify your accounts, products, messages, and orders are still there (persisted in MongoDB).

---

## Phase 12: Integrate Google Gemini AI Assistant
*(Spec Section 18, Step 12 & Section 6)*

**Goal:** Connect the backend securely to the **Google Gemini API** to answer farming questions in simple Telugu, Hindi, or English, save conversation history in MongoDB, and follow agricultural safety guidelines.

### Files to Create
**Backend:**
- `backend/services/geminiService.js` – Calls Google Gemini API (`GEMINI_API_KEY` in `.env` only, never in frontend), injects a farming safety system prompt (simple short sentences, practical steps, respond in user's selected language, never invent pesticide dosages or unsupported fertilizer quantities, ask crop/location/growth stage when needed, distinguish AI advice from verified local expert guidance).
- `backend/controllers/aiController.js` – Accepts user question + language + input method (`text` or `voice`), fetches recent `ChatHistory` for follow-up context, calls `geminiService`, saves the Q&A to MongoDB, and handles API/missing-key errors honestly.
- `backend/routes/aiRoutes.js` – `/api/ai/ask` and `/api/ai/history` endpoints.

**Frontend:**
- `frontend/src/pages/AiAssistantPage.jsx` – Clean text chat interface (voice buttons added in Phase 13), showing conversation history, follow-up questions, agricultural safety disclaimer, and clear error banners if internet or Gemini fails.

### How You Can Test It
1. Put a valid `GEMINI_API_KEY` in `backend/.env` (and test without it first to confirm you see a clear configuration error instead of a fake AI response).
2. Log in as a Farmer, open **Talk to AI Assistant**, and ask a question in Telugu, Hindi, or English (e.g., *"My paddy leaves are turning yellow. What should I do?"*).
3. Ask a follow-up question and verify the AI remembers the previous context and saves the chat in MongoDB.

---

## Phase 13: Implement Multilingual Voice Input and Output
*(Spec Section 18, Step 13 & Section 5)*

**Goal:** Turn the AI Assistant into a true **voice-first** experience with a large microphone button, listening animation, Telugu/Hindi/English speech-to-text, and speaker playback (text-to-speech).

### Files to Create
- `frontend/src/hooks/useVoiceAssistant.js` – Wraps browser `SpeechRecognition` (`te-IN`, `hi-IN`, `en-IN`) and `SpeechSynthesis` with graceful error handling for mic permission denied, unsupported browsers, or missing device language voices.
- `frontend/src/components/VoiceControls.jsx` – Large rounded **Tap-to-Speak Microphone Button**, pulsing listening animation, recognized text preview box, **Listen (Speaker)** button, and **Stop Audio** button.
- **Update** `frontend/src/pages/AiAssistantPage.jsx` – Connects `VoiceControls` to the same Gemini AI backend used by text chat, automatically reading AI answers aloud when enabled, with text input always available as a fallback.

### How You Can Test It
1. Open **Talk to AI Assistant** in Chrome or Edge on desktop/Android.
2. Select **Telugu** (or **Hindi** / **English**), tap the big microphone button, allow microphone permission, and speak a farming question.
3. Confirm your spoken words appear on screen, get sent to Gemini, and the answer is displayed and spoken aloud in the same language.
4. Test **Stop Audio** mid-sentence, and test denying microphone permission to verify a friendly multilingual error message appears with text input still working.

---

## Phase 14: Implement Farm and Crop Management
*(Spec Section 18, Step 14 & Section 8)*

**Goal:** Let farmers record their farm details (location, area) and manage their planted crops (name, variety, planting date, harvest date), linking crops directly to marketplace product listings.

### Files to Create
**Backend:**
- `backend/controllers/farmController.js` – Create/update farm details and CRUD for crops (`add`, `view`, `update`, `remove`).
- `backend/routes/farmRoutes.js` – `/api/farms` and `/api/crops` endpoints.

**Frontend:**
- `frontend/src/pages/MyCropsPage.jsx` – Manage farm details (location, area) and view/add/edit/delete crops with simple cards and a quick **"Sell This Crop"** button that pre-fills the Add Product form.
- **Update** `frontend/src/pages/FarmerDashboard.jsx` & `frontend/src/pages/AddProductPage.jsx` – Display farmer's active crops on the dashboard and let farmers pick from their registered crops when listing a product.

### How You Can Test It
1. Log in as a **Farmer** and open **My Crops**.
2. Save farm location and area (e.g., *2.5 acres, Guntur*), then add a crop (*Paddy, BPT 5204*).
3. Edit or remove a test crop to confirm CRUD works and persists in MongoDB.
4. Click **"Sell This Crop"** on a crop card and confirm the Add Product form pre-fills the crop name and location.

---

## Phase 15: Integrate Real Weather Information
*(Spec Section 18, Step 15 & Section 11)*

**Goal:** Fetch actual, live weather data for the farmer's location (temperature, rain probability, humidity, conditions, and weather alerts) and display simple, practical farming tips based on real conditions — never fake weather data.

### Files to Create
**Backend:**
- `backend/services/weatherService.js` – Fetches real weather data from a live weather API (e.g., OpenWeatherMap using `WEATHER_API_KEY` in `.env`, or Open-Meteo geocoding + forecast) and builds honest, weather-based farming suggestions. Returns a clear error if location lookup or API fails.
- `backend/controllers/weatherController.js` & `backend/routes/weatherRoutes.js` – `/api/weather` endpoint.

**Frontend:**
- `frontend/src/components/WeatherWidget.jsx` – Clean card showing temperature, rain chance, humidity, condition icon, alerts, and simple tips in the user's language.
- `frontend/src/pages/WeatherPage.jsx` – Dedicated Weather screen accessible from the Farmer Dashboard with option to check by farm location or search another town.
- **Update** `frontend/src/pages/FarmerDashboard.jsx` – Show live `WeatherWidget` on the dashboard.

### How You Can Test It
1. Configure your weather API settings in `backend/.env` (if using OpenWeatherMap) and open the Farmer Dashboard.
2. Verify real temperature, humidity, and rain probability load for your farm's location.
3. Test entering an invalid location or disconnecting the API key to confirm the app shows an honest "Weather unavailable" message instead of fake numbers.

---

## Phase 16: Implement Notifications & SMS-Ready Architecture
*(Spec Section 18, Step 16 & Section 12, 13D–E)*

**Goal:** Store and display multilingual notifications in MongoDB for Farmers and Buyers, and prepare a clean SMS / feature-phone IVR-ready backend service that never claims SMS delivery unless a real SMS gateway confirms it.

### Files to Create
**Backend:**
- `backend/services/notificationService.js` – Creates MongoDB notifications translated/formatted for the recipient's preferred language (`en`, `te`, `hi`) for events like new purchase requests, counteroffers, order updates, weather alerts, and harvest reminders.
- `backend/services/smsService.js` – Integration-ready SMS adapter (e.g., Twilio/MSG91 interface via `.env` keys). Returns `status: "not_configured"` or gateway-confirmed status — never fakes delivery.
- `backend/routes/telephonyWebhookRoutes.js` – Clean stub/interface endpoints documenting how future SMS & regional-language IVR services connect to the same farmer, product, and order database (marked clearly as inactive until telephony provider is configured).
- `backend/controllers/notificationController.js` & `backend/routes/notificationRoutes.js` – Fetch notifications, mark as read.
- **Update** existing controllers (`purchaseRequest`, `order`, `message`, `auth`) to trigger `notificationService`.

**Frontend:**
- `frontend/src/components/NotificationBell.jsx` – Unread badge counter in header.
- `frontend/src/pages/NotificationsPage.jsx` – Clean list of notifications in the user's chosen language with "Mark as read".

### How You Can Test It
1. Have a **Buyer** send a purchase request to a **Farmer**.
2. Check the **Farmer's Notifications** page — confirm a new notification appears in the farmer's preferred language (e.g., Telugu).
3. Have the **Farmer** accept/counteroffer and verify the **Buyer** receives a notification in the buyer's preferred language.
4. Check backend logs when SMS keys are not set to verify it honestly reports `not_configured` rather than pretending an SMS was sent.

---

## Phase 17: Implement PWA, Offline Caching, IndexedDB & Low-Data Mode
*(Spec Section 18, Step 17 & Section 13)*

**Goal:** Make FarmGuard AI work reliably in rural areas with weak or disconnected internet: installable PWA, cached screens, IndexedDB offline storage, automatic sync queue with conflict safety, Low-Data Mode, and an offline multilingual farming FAQ.

### Files to Create
- `frontend/public/manifest.json` – PWA app name, green theme color, and home-screen icons.
- `frontend/public/sw.js` – Service Worker to cache core app pages, CSS, JS, and icons so the app opens offline.
- `frontend/src/services/indexedDbService.js` – Structured IndexedDB storage for cached crops, farm details, product drafts, saved advice, and the **Offline Action Queue** (`Pending`, `Syncing`, `Synced`, `Failed` with unique client request IDs to prevent duplicate submissions).
- `frontend/src/hooks/useOfflineSync.js` – Listens to online/offline events, shows pending action count, syncs queued farm/crop/draft changes automatically when internet returns, and prompts user review on conflicts.
- `frontend/src/components/ConnectionBanner.jsx` – Always-visible Online/Offline indicator, pending sync count, manual "Retry Sync" button, and **Low-Data Mode** toggle.
- `frontend/src/data/offlineFaq.js` – Curated multilingual (Telugu, Hindi, English) farming FAQ dataset stored locally.
- `frontend/src/services/offlineFaqService.js` – Searches local FAQs when offline and clearly labels answers as *"Saved offline information"* (and clearly warns that Gemini AI, live weather, and marketplace purchases require internet).
- **Update** `frontend/src/pages/AiAssistantPage.jsx`, `MyCropsPage.jsx`, `SellProductsPage.jsx`, and `MarketplacePage.jsx` to support offline drafts/FAQ and Low-Data Mode (reduced images, text-first view).

### How You Can Test It
1. Load the app normally, then turn on **Offline** mode in Browser DevTools (Network tab → Offline).
2. Refresh the page — confirm the app still opens and shows the **Offline** banner.
3. Add/edit a crop offline — verify it saves locally with a `Pending` badge (not claiming it reached the server).
4. Switch to **AI Assistant** while offline and search a common farming question — confirm a saved offline FAQ answer appears in Telugu/Hindi/English labeled as saved offline info.
5. Turn the internet back **Online** — confirm the queued crop edit automatically syncs (`Syncing` → `Synced`) without duplicating records.
6. Toggle **Low-Data Mode** and check that marketplace pages use lightweight/compressed data.

---

## Phase 18: Test All Major Features
*(Spec Section 18, Step 18 & Section 13I)*

**Goal:** Verify the entire application works end-to-end across both roles (Farmer and Buyer), all three languages, normal/slow/offline networks, and security rules.

### Files to Create
- `backend/tests/api.smoke.test.js` – Automated backend checks for auth, two-role protection, overselling prevention, duplicate order prevention, and API error handling.
- `docs/TESTING_CHECKLIST.md` – Beginner-friendly manual verification checklist covering every requirement in Section 13I and Section 19.

### How You Can Test It
1. Run the backend smoke tests (`npm test` inside `backend/`).
2. Walk through the full end-to-end story in `docs/TESTING_CHECKLIST.md`:
   - Farmer registers in Telugu → checks real weather → talks to Gemini AI by voice → adds farm/crop → lists 50 quintals of Paddy with photo.
   - Buyer registers in Hindi → searches & compares products → sends purchase request → negotiates price directly → confirms order.
   - Farmer updates order status through completion directly with the buyer without any mandatory administrator approval or intermediary.
   - Simulate slow 3G, mid-submit disconnect, duplicate submit, and offline-to-online sync recovery.

---

## Phase 19: Prepare Deployment Instructions & Documentation
*(Spec Section 18, Step 19 & Section 16)*

**Goal:** Document all environment variables, API endpoints, and step-by-step deployment instructions so anyone can run or host FarmGuard AI cleanly in production.

### Files to Create
- `README.md` – Complete beginner-friendly setup guide (prerequisites, local run steps for frontend & backend, configuring MongoDB, Gemini API, Weather API, and optional SMS gateway).
- `docs/API.md` – Clean REST API documentation listing every endpoint, method, auth role required, and sample request/response.
- `docs/DEPLOYMENT.md` – Step-by-step hosting guide (e.g., MongoDB Atlas + Node backend on Render/Railway + React PWA frontend on Vercel/Netlify, HTTPS setup for browser microphone & PWA Service Worker).
- `.env.example` & `frontend/.env.example` – Verified templates with no real secrets committed.
- `package.json` (root) – Helpful scripts (such as running frontend and backend together locally).

### How You Can Test It
1. Follow `README.md` from scratch on a clean terminal (installing dependencies, copying `.env.example` to `.env`, starting backend and frontend).
2. Verify `npm run build` in `frontend/` completes with zero errors.
3. Confirm no real API keys or `.env` files are tracked in Git, and verify every endpoint in `docs/API.md` matches the running code.
