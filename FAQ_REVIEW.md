# Offline Farming FAQ Review Checklist (`TODO`)

**Status:** Pending subject-matter and native-language review before production rollout.

All offline farming guidance stored in [`frontend/src/data/offlineFaq.json`](frontend/src/data/offlineFaq.json) (32 topics in English `en`, Telugu `te`, and Hindi `hi` — 96 entries total) was authored as general everyday farming guidance with strict safety restrictions:

- Zero pesticide, fungicide, or herbicide chemical brand names or active ingredients.
- Zero dosages, spray dilutions, mixing ratios, or exact chemical fertilizer quantities.
- Every entry states clearly that it is **saved general farming information** (not live AI advice and not verified for a specific field) and directs farmers to local agriculture officers (such as Rythu Bharosa Kendra / Krishi Vigyan Kendra) or licensed dealers before applying inputs.

## Required Reviews Before Live Farmer Deployment

1. **Agronomy / Agriculture Expert Review**
   - Verify seasonal applicability across common Indian agro-climatic zones.
   - Confirm soil, irrigation timing, drainage, storage moisture, and harvest timing practices remain safe and accurate.
   - Confirm every `safetyNote` appropriately flags high-risk situations (crop outbreaks, safe handling, storage mold).
2. **Native Telugu Reviewer (`te`)**
   - Review natural rural conversational phrasing (`తెలుగు`), readability for low-literacy farmers, and pronunciation quality when read aloud by browser `SpeechSynthesis`.
3. **Native Hindi Reviewer (`hi`)**
   - Review natural everyday phrasing (`हिंदी`), clarity of numbered steps, and pronunciation quality during voice playback.
4. **Annual Safety Re-Audit**
   - Re-verify after any edit that no prohibited chemical name, ratio, or unverified claim is introduced.
