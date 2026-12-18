import { ensureDatabaseReady } from "../utils/ownership.js";
import {
  getVoicePublicConfig,
  parseCallStatusInput,
  parseVoiceWebhookInput,
  verifyVoiceWebhookSecret,
} from "../services/voice/providerAdapter.js";
import {
  processVoiceStatusCallback,
  processVoiceWebhookEvent,
} from "../services/voice/voiceEngine.js";

export function getVoiceConfig(_req, res) {
  return res.status(200).json(getVoicePublicConfig());
}

export async function handleVoiceWebhook(req, res) {
  if (!verifyVoiceWebhookSecret(req)) {
    return res.status(401).json({ error: "Invalid voice webhook secret." });
  }
  if (!ensureDatabaseReady(res)) return;

  try {
    const parsed = parseVoiceWebhookInput(req.body);
    const result = await processVoiceWebhookEvent(parsed);
    return res.status(result.status).json(result.payload);
  } catch {
    return res.status(500).json({ error: "Telephone assistant processing failed." });
  }
}

export async function handleVoiceStatusWebhook(req, res) {
  if (!verifyVoiceWebhookSecret(req)) {
    return res.status(401).json({ error: "Invalid voice webhook secret." });
  }
  if (!ensureDatabaseReady(res)) return;

  try {
    const parsed = parseCallStatusInput(req.body);
    const result = await processVoiceStatusCallback(parsed);
    return res.status(result.status).json(result.payload);
  } catch {
    return res.status(500).json({ error: "Could not process call status callback." });
  }
}

export async function handleVoiceSimulatorStep(req, res) {
  const isAllowed =
    process.env.NODE_ENV !== "production" &&
    String(process.env.VOICE_SIMULATOR || "").toLowerCase() === "true";

  if (!isAllowed) {
    return res.status(404).json({ error: "Telephone simulator is disabled." });
  }
  if (!ensureDatabaseReady(res)) return;

  try {
    // Dev simulator always uses the authenticated farmer's own registered number.
    const parsed = parseVoiceWebhookInput({
      ...req.body,
      callerNumber: req.user.mobile,
    });
    const result = await processVoiceWebhookEvent(parsed);
    return res.status(result.status).json({
      ...result.payload,
      simulator: true,
    });
  } catch {
    return res.status(500).json({ error: "Simulator step failed." });
  }
}
