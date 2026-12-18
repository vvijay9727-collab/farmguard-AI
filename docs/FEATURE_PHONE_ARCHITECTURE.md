# FarmGuard AI — Feature-Phone, SMS, and IVR Architecture (Design & Readiness)

> **Implementation Status (Important):**
> - **SMS notifications:** Infrastructure and logging exist (`backend/services/sms/`, `SmsLog`, opt-in toggle on user Profile, webhook skeleton), **but SMS is NOT operational unless an external provider (such as Twilio or MSG91) is configured and verified via environment variables.** With the default `SMS_PROVIDER=none`, no SMS messages are ever sent and logs record `not_configured`.
> - **IVR and feature-phone USSD/voice flows:** **NOT implemented and NOT tested.** `backend/services/ivr/` contains only a `none` placeholder interface (`status: "not_configured"`).

---

## 1. Unified Core Services (Single Source of Truth)

When feature-phone channels are added in the future, they **must not** duplicate data or business logic. Every channel (Web PWA, SMS, and IVR) connects to the same Express controllers/services and MongoDB collections:

- **Users (`User`)** — Farmer/Buyer accounts (`role: "farmer" | "buyer"`), `preferredLanguage` (`te`, `hi`, `en`), `phone`, `smsNotifications`, and `lowDataMode`. (There is no admin role.)
- **Farms & Crops (`Farm`, `Crop`)** — Saved locations, coordinates, planting dates, expected harvest dates.
- **Marketplace & Orders (`Product`, `PurchaseRequest`, `Order`)** — Farmer-owned prices/stock, atomic stock reservation, direct farmer-buyer transactions without platform middlemen or online payments.
- **Notifications & Reminders (`Notification`, `SmsLog`)** — Unified `notificationService.notify(...)` and scheduled reminders (harvest within 3 days, collection within 24 hours, forecast weather warnings).

```text
  [Smartphone PWA] ──HTTPS/JWT──┐
                                 ├──> [Express Domain Services & MongoDB]
  [SMS Gateway]    ──Webhook────┤         │
                                 │         ├──> notificationService
  [IVR / Voice]    ──Webhook────┘         ├──> services/sms/ (opt-in alerts)
                                          └──> services/ivr/ (placeholder only)
```

---

## 2. Planned SMS Command & Notification Flows (Future)

1. **Outbound Event Alerts (via `services/sms/`)**
   - Triggered only when `user.smsNotifications === true`, a valid `user.phone` exists, and `SMS_PROVIDER` is configured beyond `"none"`.
   - Events: new buyer purchase request, offer accepted/rejected/countered, collection schedule confirmed, harvest reminder, collection reminder, and forecast weather warning.
   - `SmsLog.status` stays `queued` / `sent` / `failed`; **`delivered` may only be set by the provider's signed delivery-receipt callback (`POST /api/notifications/sms-webhook`)**.
2. **Inbound Two-Way SMS Commands (Planned Future Extension)**
   - Webhook `POST /api/sms/inbound` parses short keyword commands keyed by sender phone number:
     - `REQ` / `అభ్యర్థన` — Count pending buyer requests.
     - `ACC <shortCode>` — Confirm/inspect latest order notice.
     - `PRICE <crop> <amount>` — Update farmer's own listed price (requires PIN/OTP confirmation).
     - `STOP` — Immediately sets `user.smsNotifications = false`.

---

## 3. Planned IVR Voice Menu Flows in Telugu & Hindi (Future)

A telephony gateway (e.g., Exotel / Kaleyra / Twilio Programmable Voice) calls webhooks under a future `/api/ivr/*` namespace and receives TwiML/XML or JSON call-control instructions in the caller's `preferredLanguage`:

1. **Caller Identification:** Match incoming caller ID (`From`) to `User.phone`, plus a 4-digit spoken/DTMF PIN before revealing or changing account data.
2. **Language Menu (`te` / `hi` / `en`):** Press `1` for Telugu, `2` for Hindi, `3` for English (defaults to `User.preferredLanguage`).
3. **Main IVR Menu:**
   - `1` — Weather summary & forecast warnings for the farmer's primary farm (read via pre-recorded prompts or neural TTS).
   - `2` — Buyer requests & order status summary (number of open requests, latest buyer offer, upcoming pickup schedule).
   - `3` — Request callback or record a short farming voice note forwarded to the AI assistant / saved tips.
   - `0` — Transfer/callback info for local agriculture support (no pesticide dosage guidance is ever given automatically).

---

## 4. Provider Integration Points

- **Outbound SMS Adapter (`backend/services/sms/`):** Implement `send(to, text, meta)` returning `{ providerMessageId, status }` and wire real HMAC signature verification on `POST /api/notifications/sms-webhook`.
- **IVR Adapter (`backend/services/ivr/`):** Future implementations of `startOutboundCall`, `handleInboundMenu`, and `handleDtmfSelection` alongside telephony webhook handlers.
- **Environment Variables:** Configure `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID`, webhook secret keys, and IVR provider credentials purely via `.env` (never committed or exposed to clients).

---

## 5. Security & Privacy Considerations

- **Signature Verification:** Every inbound SMS/IVR webhook and delivery receipt **must** verify the telephony provider's cryptographic signature header before mutating state or logging `delivered`.
- **Phone Number Privacy:** Buyer/farmer phone numbers stored on `User` and `SmsLog` are never leaked in marketplace listings or direct order responses unless the owner explicitly toggles per-order contact-sharing consent.
- **Caller Spoofing Defense:** Caller ID alone is insufficient for state-changing actions (like accepting an order or changing price); require a 4-digit voice/DTMF PIN + rate limiting per phone number.
- **Replay & Rate Protection:** Deduplicate telephony webhooks by provider `CallSid` / `MessageSid` and enforce per-number request caps.
- **Role Boundary:** Only `farmer` and `buyer` roles exist in the platform. There is no admin panel, admin login, or admin override route.
