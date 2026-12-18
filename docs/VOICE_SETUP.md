# FarmGuard AI — Telephone Assistant Setup Guide (Phase 1: Keypad Only)

> **Honest Status:** **Tested in mock mode only. Not verified on a real call until a provider is configured.**

---

## 1. Architecture Overview

The Telephone Assistant lets registered **Farmers** (two roles only: `farmer` and `buyer`, **no admin**) call a phone number and interact via **DTMF keypad** in **Telugu (`te`)**, **English (`en`)**, or **Hindi (`hi`)** without requiring a smartphone app or live internet on the farmer's handset during the call.

```text
[Farmer Feature Phone / Basic Mobile]
       │  (PSTN Voice + DTMF Keypad)
       ▼
[Cloud Telephony Provider (Inbound Number)]
       │  HTTPS POST /api/voice/webhook  (verified via VOICE_WEBHOOK_SECRET)
       │  HTTPS POST /api/voice/status
       ▼
[backend/services/voice/providerAdapter.js] ── normalizes provider request/response
       │
       ▼
[backend/services/voice/voiceEngine.js] ── idempotency (VoiceWebhookEvent) + atomic VoiceSession
       ├──> Auth: User.phoneNormalized (+91 E.164) + bcrypt Phone PIN (5-try 15m lock)
       ├──> Sell: services/productDomainService.js (source: "voice_call")
       ├──> Wanted List: services/requirementDomainService.js (source: "voice_call")
       ├──> My Products & Orders: Farmer-scoped MongoDB queries
       └──> Transport: services/orderService.js (proposeOrderCollectionDetails)
```

### Privacy & Security Safeguards
- **No call recording:** Calls announce that call audio is not recorded, and no recordings or audio files are stored.
- **No SMS / No OTP / No passwords on calls:** Authentication uses the caller's normalized `+91` phone number paired with a **4-digit keypad PIN** configured by the logged-in farmer inside their web **Profile** page (`POST /api/auth/phone-pin`). PINs are `bcrypt`-hashed and never returned or logged.
- **5-attempt lockout:** 5 consecutive wrong PIN attempts lock phone login for that account for 15 minutes with generic messaging.
- **Masked caller numbers:** `VoiceSession` and `VoiceCallLog` only persist masked caller strings (e.g. `+91******3210`).

---

## 2. Mock Mode vs Live Mode

### Mock Mode (Default Development / Testing)
- Environment configuration:
  - `VOICE_PROVIDER=none`
  - `VOICE_MODE=mock`
  - `VOICE_WEBHOOK_SECRET=<strong-random-secret>`
  - `VOICE_SIMULATOR=true` (available only when `NODE_ENV !== "production"`)
- Webhook endpoints return structured JSON (`{ action, promptText, language, bcp47, maxDigits, finishOnKey, expectedDigits, transferTo }`) instead of vendor-specific XML/TwiML.
- Automated tests (`npm run test:voice --prefix backend`) and the optional Profile **"Simulator, not a real call"** drawer exercise the real backend state machine, database, and shared services.

### Live Mode (Before Connecting a Telephony Provider)
- Set `VOICE_PROVIDER=<provider_name>`, `VOICE_MODE=live`, `VOICE_API_KEY`, `VOICE_API_SECRET`, `VOICE_NUMBER`, `VOICE_WEBHOOK_SECRET`, and `SUPPORT_PHONE` (if human support forwarding is enabled).
- Set `VOICE_SIMULATOR=false` (never enable the simulator in production).
- Add vendor-specific response formatting (e.g. XML/TwiML/NCCO) inside `backend/services/voice/providerAdapter.js` while keeping all IVR logic inside `voiceEngine.js`.

---

## 3. Checklist: What to Confirm with Any Telephony Provider

Before switching `VOICE_MODE=live` and announcing a phone number to farmers, verify every item with your chosen cloud telephony vendor (e.g. Exotel, Knowlarity, Ozontel, Twilio):

1. **Inbound Virtual Phone Number (`VOICE_NUMBER`):** Confirm toll-free vs local/DID availability and concurrent channel capacity in your target states (Andhra Pradesh, Telangana, etc.).
2. **Webhook Delivery & Retries:** Confirm your HTTPS endpoint (`https://<your-domain>/api/voice/webhook` and `/api/voice/status`) is reachable publicly over TLS, passes `x-voice-webhook-secret` (or provider HMAC signature verification), and handles duplicate webhook retries cleanly (already guarded by `VoiceWebhookEvent` TTL deduplication).
3. **DTMF Digit Collection:** Confirm keypad `gather` behavior (`numDigits`, `#` terminator stripping, silence timeout seconds, and empty-digit callback on timeout).
4. **Text-to-Speech (TTS) Language Support (CRITICAL):** Verify native TTS pronunciation quality for **Telugu (`te-IN`)**, **Hindi (`hi-IN`)**, and **Indian English (`en-IN`)**. If a vendor lacks natural Telugu TTS, pre-recorded `.wav`/`.mp3` prompt clips paired with dynamic number/price audio playback should be used instead of robotic fallback voices.
5. **Call Forwarding (`SUPPORT_PHONE`):** Confirm `<Dial>` / call-bridge syntax, caller-ID preservation, and billing rate when Option `0` transfers to a support agent.
6. **Pricing & Trial Limits:** Confirm per-minute inbound call legs, TTS character charges, virtual number monthly rental, and free-trial sandbox restrictions (many trial accounts only allow calls from verified whitelisted test numbers).
7. **India Compliance & Sign-Up Requirements:** Complete business/individual KYC, GST/entity documents, and TRAI cloud telephony compliance requirements applicable to inbound farmer helplines in India.
8. **End-to-End Hardware Test:** Make real phone calls from Android and basic keypad feature phones to verify real DTMF timing, Telugu/Hindi audio clarity, dropped-call cleanup, and PIN lockout before rollout.
