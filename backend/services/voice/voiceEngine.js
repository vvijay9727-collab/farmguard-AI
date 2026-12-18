import bcrypt from "bcryptjs";
import User from "../../models/User.js";
import Product from "../../models/Product.js";
import PurchaseRequest, { OPEN_REQUEST_STATUSES } from "../../models/PurchaseRequest.js";
import RequirementResponse from "../../models/RequirementResponse.js";
import Order from "../../models/Order.js";
import VoiceSession from "../../models/VoiceSession.js";
import VoiceCallLog from "../../models/VoiceCallLog.js";
import VoiceWebhookEvent from "../../models/VoiceWebhookEvent.js";
import { createFarmerProduct } from "../productDomainService.js";
import {
  listMatchedOpenRequirementsForVoice,
  submitFarmerRequirementResponse,
} from "../requirementDomainService.js";
import { proposeOrderCollectionDetails } from "../orderService.js";
import { buildVoiceResponse } from "./providerAdapter.js";
import { getVoiceCropLabel, getVoiceUnitLabel, voiceT } from "./voicePrompts.js";

const SESSION_TTL_MS = 30 * 60 * 1000;
const WEBHOOK_DEDUP_TTL_MS = 24 * 60 * 60 * 1000;
const PIN_LOCK_DURATION_MS = 15 * 60 * 1000;
const MAX_WRONG_PINS = 5;

const CROP_MAP = {
  "1": { nameEn: "Paddy", category: "grains" },
  "2": { nameEn: "Rice", category: "grains" },
  "3": { nameEn: "Maize", category: "grains" },
  "4": { nameEn: "Chilli", category: "spices" },
  "5": { nameEn: "Cotton", category: "other" },
  "6": { nameEn: "Farm Produce", category: "other" },
};

const UNIT_MAP = {
  "1": "kg",
  "2": "quintal",
  "3": "tonne",
};

const GRADE_MAP = {
  "1": "Grade A",
  "2": "Grade B",
  "3": "Grade C",
  "4": "",
};

function parseDayMonthDate(ddmm) {
  if (!/^[0-9]{4}$/.test(ddmm)) return null;
  const day = Number(ddmm.slice(0, 2));
  const month = Number(ddmm.slice(2, 4));
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const now = new Date();
  let year = now.getFullYear();
  let candidate = new Date(year, month - 1, day, 10, 0, 0, 0);
  if (
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (candidate < todayStart) {
    year += 1;
    candidate = new Date(year, month - 1, day, 10, 0, 0, 0);
  }
  return candidate;
}

async function saveSessionStateAtomic(session, patch) {
  const updated = await VoiceSession.findOneAndUpdate(
    { _id: session._id, version: session.version },
    {
      $set: {
        ...patch,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
      $inc: { version: 1 },
    },
    { new: true }
  );
  return updated;
}

async function buildPromptForState(session, farmer, prefix = "") {
  const lang = session.language || "te";
  const draft = session.data || {};
  let key = "mainMenu";
  let vars = {};
  let maxDigits = 1;
  let expectedDigits = "1,2,3,4,9,0";
  let finishOnKey = "#";

  switch (session.state) {
    case "GREETING_LANG":
      key = "greeting";
      expectedDigits = "1,2,3";
      break;
    case "AUTH_PIN":
      key = "enterPin";
      maxDigits = 4;
      expectedDigits = "4 digits + #";
      break;
    case "MAIN_MENU":
      key = "mainMenu";
      expectedDigits = "1,2,3,4,9,0";
      break;
    case "SELL_CROP":
      key = "sellCrop";
      expectedDigits = "1,2,3,4,5,6,0";
      break;
    case "SELL_QTY":
      key = "sellQty";
      maxDigits = 6;
      expectedDigits = "digits + #";
      break;
    case "SELL_UNIT":
      key = "sellUnit";
      expectedDigits = "1,2,3";
      break;
    case "SELL_PRICE":
      key = "sellPrice";
      maxDigits = 6;
      expectedDigits = "digits + #";
      break;
    case "SELL_LOCATION":
      key = "sellLocation";
      vars = { village: farmer?.location || "village" };
      expectedDigits = "1,0";
      break;
    case "SELL_GRADE":
      key = "sellGrade";
      expectedDigits = "1,2,3,4";
      break;
    case "SELL_AGMARK_OPT":
      key = "sellAgmarkOpt";
      expectedDigits = "1,2";
      break;
    case "SELL_AGMARK_DIGITS":
      key = "sellAgmarkDigits";
      maxDigits = 20;
      expectedDigits = "digits + #";
      break;
    case "SELL_CONFIRM": {
      key = "sellConfirm";
      const cropLabel = getVoiceCropLabel(lang, draft.cropDigit || "1");
      const unitLabel = getVoiceUnitLabel(lang, draft.unit || "quintal");
      vars = {
        crop: cropLabel,
        qty: draft.quantity,
        unit: unitLabel,
        price: draft.pricePerUnit,
        village: draft.location,
        gradePart: draft.grade ? `, ${draft.grade}` : "",
        agmarkPart: draft.agmarkNumber
          ? `, AGMARK ${draft.agmarkNumber} (not verified)`
          : "",
      };
      expectedDigits = "1,2";
      break;
    }
    case "WANTED_BROWSE": {
      const list = draft.wantedList || [];
      const idx = draft.wantedIdx || 0;
      const item = list[idx];
      if (!item) {
        key = "wantedEmpty";
        break;
      }
      key = "wantedItem";
      vars = {
        idx: idx + 1,
        total: list.length,
        crop: item.productName,
        qty: item.remainingQuantity,
        unit: getVoiceUnitLabel(lang, item.unit),
        location: item.location,
        pricePart: item.maxPricePerUnit
          ? `, max ₹${item.maxPricePerUnit}`
          : "",
      };
      expectedDigits = "1,2,9,0";
      break;
    }
    case "WANTED_PICK_PRODUCT": {
      const item = (draft.wantedList || [])[draft.wantedIdx || 0];
      const opts = (item?.matchingProducts || [])
        .map((p, i) => `${i + 1} ${p.productName}`)
        .join(", ");
      key = "wantedPickProduct";
      vars = { options: opts };
      expectedDigits = (item?.matchingProducts || [])
        .map((_p, i) => String(i + 1))
        .join(",");
      break;
    }
    case "WANTED_QTY":
      key = "wantedQty";
      maxDigits = 6;
      vars = {
        maxQty: draft.wantedMaxQty,
        unit: getVoiceUnitLabel(lang, draft.wantedUnit),
      };
      expectedDigits = "digits + # or #";
      break;
    case "WANTED_CONFIRM":
      key = "wantedConfirm";
      vars = {
        product: draft.wantedProductName,
        qty: draft.wantedOfferQty,
        unit: getVoiceUnitLabel(lang, draft.wantedUnit),
        price: draft.wantedPricePerUnit,
      };
      expectedDigits = "1,2";
      break;
    case "SUMMARY_BROWSE": {
      const lines = draft.summaryLines || [];
      if (draft.summaryCursor === undefined || draft.summaryCursor === 0) {
        key = "summaryRead";
        vars = draft.summaryStats || {};
      } else {
        const line = lines[draft.summaryCursor - 1];
        key = "summaryNextItem";
        vars = { idx: draft.summaryCursor, line };
      }
      expectedDigits = "1,9,0";
      break;
    }
    case "TRANSPORT_BROWSE": {
      const orders = draft.transportOrders || [];
      const cur = orders[draft.transportIdx || 0];
      key = "transportItem";
      vars = {
        product: cur.productName,
        qty: cur.quantity,
        unit: getVoiceUnitLabel(lang, cur.unit),
        location: cur.buyerLocation || "",
      };
      expectedDigits = "1,2,9,0";
      break;
    }
    case "TRANSPORT_DELIVERY_DATE":
      key = "transportDate";
      maxDigits = 4;
      expectedDigits = "DDMM + #";
      break;
    case "TRANSPORT_CONFIRM":
      key = "transportConfirm";
      vars = {
        product: draft.transportOrderProduct,
        methodText: voiceT(
          lang,
          draft.transportMethod === "buyer_pickup" ? "methodPickup" : "methodDelivery"
        ),
        dateText: draft.transportDateDisplay,
      };
      expectedDigits = "1,2";
      break;
    default:
      key = "mainMenu";
      expectedDigits = "1,2,3,4,9,0";
  }

  return {
    meta: { maxDigits, expectedDigits, finishOnKey },
    promptText: `${prefix}${voiceT(lang, key, vars)}`,
  };
}

async function handleSilenceOrInvalid(session, farmer, type, callLog) {
  const lang = session.language || "te";
  if (type === "silence") {
    const nextSilence = (session.silenceStrikes || 0) + 1;
    if (nextSilence >= 3) {
      await saveSessionStateAtomic(session, {
        silenceStrikes: nextSilence,
        status: "ended",
        state: "ENDED",
      });
      await VoiceCallLog.updateOne(
        { _id: callLog._id },
        { $set: { outcome: "timeout" } }
      );
      return buildVoiceResponse({
        action: "hangup",
        callId: session.callId,
        language: lang,
        state: "ENDED",
        sessionStatus: "ended",
        promptText: voiceT(lang, "silenceGoodbye"),
        expectedDigits: "",
      });
    }
    const updated = await saveSessionStateAtomic(session, {
      silenceStrikes: nextSilence,
    });
    const built = await buildPromptForState(
      updated,
      farmer,
      voiceT(lang, "silenceRepeat")
    );
    return buildVoiceResponse({
      action: "gather",
      callId: session.callId,
      language: lang,
      state: updated.state,
      ...built.meta,
      promptText: built.promptText,
    });
  }

  // Invalid digit strike -> 3 strikes sends user back to MAIN_MENU (unless pre-auth)
  const nextInvalid = (session.invalidStrikes || 0) + 1;
  if (
    nextInvalid >= 3 &&
    session.state !== "GREETING_LANG" &&
    session.state !== "AUTH_PIN"
  ) {
    const updated = await saveSessionStateAtomic(session, {
      invalidStrikes: 0,
      silenceStrikes: 0,
      state: "MAIN_MENU",
      data: {},
    });
    const built = await buildPromptForState(
      updated,
      farmer,
      voiceT(lang, "invalidBackToMenu")
    );
    return buildVoiceResponse({
      action: "gather",
      callId: session.callId,
      language: lang,
      state: updated.state,
      ...built.meta,
      promptText: built.promptText,
    });
  }

  const updated = await saveSessionStateAtomic(session, {
    invalidStrikes: nextInvalid,
  });
  const built = await buildPromptForState(
    updated,
    farmer,
    `${voiceT(lang, "invalidKey")} `
  );
  return buildVoiceResponse({
    action: "gather",
    callId: session.callId,
    language: lang,
    state: updated.state,
    ...built.meta,
    promptText: built.promptText,
  });
}

async function prepareFarmerSummary(farmer, lang) {
  const [products, reqCount, approvedRespCount, orders] = await Promise.all([
    Product.find({ farmerId: farmer._id }).sort({ createdAt: -1 }),
    PurchaseRequest.countDocuments({
      farmerId: farmer._id,
      status: { $in: OPEN_REQUEST_STATUSES },
    }),
    RequirementResponse.countDocuments({
      farmerId: farmer._id,
      status: "buyer_approved",
    }),
    Order.find({ farmerId: farmer._id }).sort({ createdAt: -1 }).limit(5),
  ]);

  const totalsByUnit = {};
  for (const p of products) {
    if (p.availability === "available" && p.quantity > 0) {
      totalsByUnit[p.unit] = (totalsByUnit[p.unit] || 0) + p.quantity;
    }
  }
  const stockParts = Object.entries(totalsByUnit).map(
    ([u, qty]) => `${qty} ${getVoiceUnitLabel(lang, u)}`
  );
  const stockText = stockParts.length > 0 ? stockParts.join(", ") : "0 stock";

  const latestOrder = orders[0]
    ? `Latest order: ${orders[0].productName}, ${orders[0].quantity} ${getVoiceUnitLabel(lang, orders[0].unit)}, ${orders[0].status}.`
    : "";

  const summaryLines = [
    ...products.slice(0, 3).map(
      (p) =>
        `${p.productName}: ${p.quantity} ${getVoiceUnitLabel(lang, p.unit)}, ₹${p.pricePerUnit}`
    ),
    ...orders.slice(0, 3).map(
      (o) =>
        `Order ${o.productName}: ${o.quantity} ${getVoiceUnitLabel(lang, o.unit)}, ${o.status}`
    ),
  ];

  return {
    summaryStats: {
      prodCount: products.length,
      stockText,
      reqCount,
      respCount: approvedRespCount,
      orderCount: orders.length,
      latestOrder,
    },
    summaryLines,
  };
}

/**
 * Processes an incoming telephone IVR webhook or dev-simulator step idempotently and atomically.
 * Never logs PINs, never stores call audio, never reads another farmer's data.
 */
export async function processVoiceWebhookEvent(parsed) {
  if (!parsed.callId) {
    return { status: 400, payload: { error: "callId is required." } };
  }

  const eventKey = `${parsed.callId}:${parsed.step}`;
  const existingEvent = await VoiceWebhookEvent.findOne({ eventKey });
  if (existingEvent) {
    return {
      status: 200,
      payload: { ...existingEvent.responsePayload, deduplicated: true },
    };
  }

  const replyAndRecord = async (payload) => {
    try {
      await VoiceWebhookEvent.create({
        eventKey,
        callId: parsed.callId,
        step: parsed.step,
        responsePayload: payload,
        expiresAt: new Date(Date.now() + WEBHOOK_DEDUP_TTL_MS),
      });
    } catch (dupErr) {
      if (dupErr?.code === 11000) {
        const stored = await VoiceWebhookEvent.findOne({ eventKey });
        if (stored) return { status: 200, payload: { ...stored.responsePayload, deduplicated: true } };
      }
    }
    return { status: 200, payload };
  };

  // Lookup caller by normalized E.164 phone
  const callerUser = parsed.normalizedCaller
    ? await User.findOne({ phoneNormalized: parsed.normalizedCaller }).select(
        "+phonePinHash +phonePinFailedAttempts +phonePinLockedUntil"
      )
    : null;

  let session = await VoiceSession.findOne({ callId: parsed.callId });
  let callLog = await VoiceCallLog.findOne({ callId: parsed.callId });

  // First event of call: validate caller is a registered farmer (unknown/buyer rejected politely)
  if (!session) {
    const initialLang =
      callerUser && ["te", "en", "hi"].includes(callerUser.preferredLanguage)
        ? callerUser.preferredLanguage
        : "te";

    callLog = await VoiceCallLog.create({
      callId: parsed.callId,
      userId: callerUser?._id || null,
      maskedCallerNumber: parsed.maskedCallerNumber,
      duration: 0,
      outcome: "in_progress",
      errors: [],
    });

    if (!callerUser || callerUser.role !== "farmer") {
      await VoiceCallLog.updateOne(
        { _id: callLog._id },
        { $set: { outcome: "rejected_non_farmer" } }
      );
      session = await VoiceSession.create({
        callId: parsed.callId,
        maskedCallerNumber: parsed.maskedCallerNumber,
        userId: callerUser?._id || null,
        language: initialLang,
        state: "ENDED",
        status: "ended",
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      });
      return replyAndRecord(
        buildVoiceResponse({
          action: "hangup",
          callId: parsed.callId,
          language: initialLang,
          state: "ENDED",
          sessionStatus: "ended",
          promptText: voiceT(initialLang, "unknownOrBuyer"),
          expectedDigits: "",
        })
      );
    }

    session = await VoiceSession.create({
      callId: parsed.callId,
      maskedCallerNumber: parsed.maskedCallerNumber,
      userId: callerUser._id,
      language: initialLang,
      state: "GREETING_LANG",
      status: "active",
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    });

    // Initial inbound ring without digits yet -> return Greeting + Language Menu
    if (parsed.isInitialEvent && !parsed.digits) {
      const built = await buildPromptForState(session, callerUser);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: session.callId,
          language: session.language,
          state: session.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }
  }

  if (session.status !== "active") {
    return replyAndRecord(
      buildVoiceResponse({
        action: "hangup",
        callId: session.callId,
        language: session.language,
        state: session.state,
        sessionStatus: session.status,
        promptText: voiceT(session.language, "silenceGoodbye"),
        expectedDigits: "",
      })
    );
  }

  const farmer = callerUser;
  if (!farmer || farmer.role !== "farmer") {
    return replyAndRecord(
      buildVoiceResponse({
        action: "hangup",
        callId: session.callId,
        language: session.language,
        state: "ENDED",
        sessionStatus: "ended",
        promptText: voiceT(session.language, "unknownOrBuyer"),
        expectedDigits: "",
      })
    );
  }

  const digits = parsed.digits;
  const rawHadHash = parsed.rawDigits.includes("#");
  const lang = session.language || "te";

  // Check silence (no digits and not a # default-accept)
  if (!digits && !rawHadHash) {
    return replyAndRecord(
      await handleSilenceOrInvalid(session, farmer, "silence", callLog)
    );
  }

  // State machine transitions
  switch (session.state) {
    case "GREETING_LANG": {
      const langMap = { "1": "te", "2": "en", "3": "hi" };
      const chosenLang = langMap[digits];
      if (!chosenLang) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      if (farmer.preferredLanguage !== chosenLang) {
        await User.updateOne(
          { _id: farmer._id },
          { $set: { preferredLanguage: chosenLang } }
        );
      }
      const next = await saveSessionStateAtomic(session, {
        language: chosenLang,
        state: "AUTH_PIN",
        silenceStrikes: 0,
        invalidStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: next.language,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "AUTH_PIN": {
      const now = new Date();
      const isLocked =
        farmer.phonePinLockedUntil && farmer.phonePinLockedUntil > now;

      let pinValid = false;
      if (!isLocked && /^[0-9]{4}$/.test(digits) && farmer.phonePinHash) {
        pinValid = await bcrypt.compare(digits, farmer.phonePinHash);
      }

      if (!pinValid) {
        if (!isLocked) {
          const nextFails = (farmer.phonePinFailedAttempts || 0) + 1;
          const lockUntil =
            nextFails >= MAX_WRONG_PINS
              ? new Date(now.getTime() + PIN_LOCK_DURATION_MS)
              : null;
          await User.updateOne(
            { _id: farmer._id },
            {
              $set: {
                phonePinFailedAttempts: nextFails,
                ...(lockUntil ? { phonePinLockedUntil: lockUntil } : {}),
              },
            }
          );
          if (lockUntil) {
            await VoiceCallLog.updateOne(
              { _id: callLog._id },
              {
                $set: { outcome: "auth_failed" },
                $push: { errors: "PIN_LOCKED_15M" },
              }
            );
          }
        }
        const nextFailsSession = (session.invalidStrikes || 0) + 1;
        if (nextFailsSession >= 3 || isLocked) {
          await saveSessionStateAtomic(session, {
            state: "ENDED",
            status: "ended",
            invalidStrikes: nextFailsSession,
          });
          await VoiceCallLog.updateOne(
            { _id: callLog._id },
            { $set: { outcome: "auth_failed" } }
          );
          return replyAndRecord(
            buildVoiceResponse({
              action: "hangup",
              callId: session.callId,
              language: lang,
              state: "ENDED",
              sessionStatus: "ended",
              promptText: voiceT(lang, "authFailedGeneric"),
              expectedDigits: "",
            })
          );
        }
        const next = await saveSessionStateAtomic(session, {
          invalidStrikes: nextFailsSession,
          silenceStrikes: 0,
        });
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: "AUTH_PIN",
            maxDigits: 4,
            expectedDigits: "4 digits + #",
            promptText: `${voiceT(lang, "authFailedGeneric")} ${voiceT(lang, "enterPin")}`,
          })
        );
      }

      // PIN valid -> clear failed counters and go to MAIN_MENU
      await User.updateOne(
        { _id: farmer._id },
        { $set: { phonePinFailedAttempts: 0, phonePinLockedUntil: null } }
      );
      const next = await saveSessionStateAtomic(session, {
        state: "MAIN_MENU",
        silenceStrikes: 0,
        invalidStrikes: 0,
        data: {},
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "MAIN_MENU": {
      if (digits === "9") {
        const next = await saveSessionStateAtomic(session, {
          silenceStrikes: 0,
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }

      if (digits === "1") {
        const next = await saveSessionStateAtomic(session, {
          state: "SELL_CROP",
          data: {},
          silenceStrikes: 0,
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }

      if (digits === "2") {
        const matched = await listMatchedOpenRequirementsForVoice(farmer._id);
        if (matched.length === 0) {
          const next = await saveSessionStateAtomic(session, {
            state: "MAIN_MENU",
            data: {},
            silenceStrikes: 0,
            invalidStrikes: 0,
          });
          const built = await buildPromptForState(
            next,
            farmer,
            voiceT(lang, "wantedEmpty")
          );
          return replyAndRecord(
            buildVoiceResponse({
              action: "gather",
              callId: next.callId,
              language: lang,
              state: next.state,
              ...built.meta,
              promptText: built.promptText,
            })
          );
        }

        const compactList = matched.map((m) => ({
          id: m.requirement._id.toString(),
          productName: m.requirement.productName,
          category: m.requirement.category,
          unit: m.requirement.unit,
          remainingQuantity: m.remainingQuantity,
          maxPricePerUnit: m.requirement.maxPricePerUnit,
          location: m.requirement.location,
          matchingProducts: m.matchingProducts.map((p) => ({
            id: p._id.toString(),
            productName: p.productName,
            quantity: p.quantity,
            pricePerUnit: p.pricePerUnit,
          })),
        }));
        const next = await saveSessionStateAtomic(session, {
          state: "WANTED_BROWSE",
          data: { wantedList: compactList, wantedIdx: 0 },
          silenceStrikes: 0,
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }

      if (digits === "3") {
        const summary = await prepareFarmerSummary(farmer, lang);
        const next = await saveSessionStateAtomic(session, {
          state: "SUMMARY_BROWSE",
          data: { ...summary, summaryCursor: 0 },
          silenceStrikes: 0,
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }

      if (digits === "4") {
        const orders = await Order.find({
          farmerId: farmer._id,
          status: "accepted",
          "collectionDetails.proposedBy": null,
        })
          .populate({ path: "buyerId", select: "location" })
          .sort({ createdAt: -1 })
          .limit(10);

        if (orders.length === 0) {
          const next = await saveSessionStateAtomic(session, {
            state: "MAIN_MENU",
            data: {},
            silenceStrikes: 0,
            invalidStrikes: 0,
          });
          const built = await buildPromptForState(
            next,
            farmer,
            voiceT(lang, "transportEmpty")
          );
          return replyAndRecord(
            buildVoiceResponse({
              action: "gather",
              callId: next.callId,
              language: lang,
              state: next.state,
              ...built.meta,
              promptText: built.promptText,
            })
          );
        }

        const transportOrders = orders.map((o) => ({
          id: o._id.toString(),
          productName: o.productName,
          quantity: o.quantity,
          unit: o.unit,
          buyerLocation: o.buyerId?.location || "",
        }));
        const next = await saveSessionStateAtomic(session, {
          state: "TRANSPORT_BROWSE",
          data: { transportOrders, transportIdx: 0 },
          silenceStrikes: 0,
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }

      if (digits === "0") {
        const supportPhone = (process.env.SUPPORT_PHONE || "").trim();
        if (supportPhone) {
          await saveSessionStateAtomic(session, {
            state: "ENDED",
            status: "completed",
          });
          await VoiceCallLog.updateOne(
            { _id: callLog._id },
            { $set: { outcome: "transferred" } }
          );
          return replyAndRecord(
            buildVoiceResponse({
              action: "forward",
              callId: session.callId,
              language: lang,
              state: "ENDED",
              sessionStatus: "completed",
              transferTo: supportPhone,
              promptText: voiceT(lang, "supportForward"),
              expectedDigits: "",
            })
          );
        }
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          silenceStrikes: 0,
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(
          next,
          farmer,
          voiceT(lang, "supportUnavailable")
        );
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }

      return replyAndRecord(
        await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
      );
    }

    // ---------------- SELL FLOW ----------------
    case "SELL_CROP": {
      if (digits === "0") {
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          data: {},
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      const crop = CROP_MAP[digits];
      if (!crop) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "SELL_QTY",
        data: {
          cropDigit: digits,
          productName: crop.nameEn,
          category: crop.category,
        },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "SELL_QTY": {
      const qty = Number(digits);
      if (!/^[0-9]+$/.test(digits) || !Number.isFinite(qty) || qty <= 0) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "SELL_UNIT",
        data: { ...(session.data || {}), quantity: qty },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "SELL_UNIT": {
      const unit = UNIT_MAP[digits];
      if (!unit) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "SELL_PRICE",
        data: { ...(session.data || {}), unit },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "SELL_PRICE": {
      const price = Number(digits);
      if (!/^[0-9]+$/.test(digits) || !Number.isFinite(price) || price <= 0) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "SELL_LOCATION",
        data: { ...(session.data || {}), pricePerUnit: price },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "SELL_LOCATION": {
      if (digits === "0") {
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          data: {},
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits !== "1") {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "SELL_GRADE",
        data: { ...(session.data || {}), location: farmer.location },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "SELL_GRADE": {
      if (!(digits in GRADE_MAP)) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "SELL_AGMARK_OPT",
        data: { ...(session.data || {}), grade: GRADE_MAP[digits] },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "SELL_AGMARK_OPT": {
      if (digits === "1") {
        const next = await saveSessionStateAtomic(session, {
          state: "SELL_AGMARK_DIGITS",
          invalidStrikes: 0,
          silenceStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "2") {
        const next = await saveSessionStateAtomic(session, {
          state: "SELL_CONFIRM",
          data: { ...(session.data || {}), agmarkNumber: "" },
          invalidStrikes: 0,
          silenceStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      return replyAndRecord(
        await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
      );
    }

    case "SELL_AGMARK_DIGITS": {
      if (!/^[0-9]{2,20}$/.test(digits)) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "SELL_CONFIRM",
        data: { ...(session.data || {}), agmarkNumber: digits },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "SELL_CONFIRM": {
      if (digits === "2") {
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          data: {},
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(
          next,
          farmer,
          voiceT(lang, "sellCancelled")
        );
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits !== "1") {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }

      const draft = session.data || {};
      const product = await createFarmerProduct({
        farmerId: farmer._id,
        productData: {
          productName: draft.productName,
          category: draft.category,
          quantity: draft.quantity,
          unit: draft.unit,
          pricePerUnit: draft.pricePerUnit,
          quality: draft.grade || "",
          harvestDate: new Date(),
          location: draft.location || farmer.location,
          availability: "available",
        },
        images: [],
        source: "voice_call",
        agmarkNumber: draft.agmarkNumber || "",
      });

      const next = await saveSessionStateAtomic(session, {
        state: "MAIN_MENU",
        data: { lastCreatedProductId: product._id.toString() },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      await VoiceCallLog.updateOne(
        { _id: callLog._id },
        { $set: { outcome: "completed" } }
      );
      const built = await buildPromptForState(
        next,
        farmer,
        voiceT(lang, "sellSaved")
      );
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    // ---------------- WANTED LIST FLOW ----------------
    case "WANTED_BROWSE": {
      const draft = session.data || {};
      const list = draft.wantedList || [];
      const idx = draft.wantedIdx || 0;
      const curItem = list[idx];

      if (digits === "0") {
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          data: {},
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "9") {
        const built = await buildPromptForState(session, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: session.callId,
            language: lang,
            state: session.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "2") {
        const nextIdx = idx + 1;
        if (nextIdx >= list.length) {
          const next = await saveSessionStateAtomic(session, {
            state: "MAIN_MENU",
            data: {},
          });
          const built = await buildPromptForState(
            next,
            farmer,
            voiceT(lang, "wantedEmpty")
          );
          return replyAndRecord(
            buildVoiceResponse({
              action: "gather",
              callId: next.callId,
              language: lang,
              state: next.state,
              ...built.meta,
              promptText: built.promptText,
            })
          );
        }
        const next = await saveSessionStateAtomic(session, {
          data: { ...draft, wantedIdx: nextIdx },
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "1" && curItem) {
        const next = await saveSessionStateAtomic(session, {
          state: "WANTED_PICK_PRODUCT",
          invalidStrikes: 0,
          silenceStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      return replyAndRecord(
        await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
      );
    }

    case "WANTED_PICK_PRODUCT": {
      const draft = session.data || {};
      const item = (draft.wantedList || [])[draft.wantedIdx || 0];
      const pickIndex = Number(digits) - 1;
      const chosenProd =
        Number.isInteger(pickIndex) &&
        pickIndex >= 0 &&
        pickIndex < (item?.matchingProducts?.length || 0)
          ? item.matchingProducts[pickIndex]
          : null;

      if (!chosenProd || !item) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }

      const maxQty = Math.min(
        Number(item.remainingQuantity),
        Number(chosenProd.quantity)
      );
      const next = await saveSessionStateAtomic(session, {
        state: "WANTED_QTY",
        data: {
          ...draft,
          wantedReqId: item.id,
          wantedProductId: chosenProd.id,
          wantedProductName: chosenProd.productName,
          wantedPricePerUnit: chosenProd.pricePerUnit,
          wantedUnit: item.unit,
          wantedMaxQty: maxQty,
        },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "WANTED_QTY": {
      const draft = session.data || {};
      const offerQty =
        !digits && rawHadHash ? Number(draft.wantedMaxQty) : Number(digits);
      if (
        !Number.isFinite(offerQty) ||
        offerQty <= 0 ||
        offerQty > Number(draft.wantedMaxQty)
      ) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "WANTED_CONFIRM",
        data: { ...draft, wantedOfferQty: offerQty },
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "WANTED_CONFIRM": {
      if (digits === "2") {
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          data: {},
        });
        const built = await buildPromptForState(
          next,
          farmer,
          voiceT(lang, "sellCancelled")
        );
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits !== "1") {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }

      const draft = session.data || {};
      const result = await submitFarmerRequirementResponse({
        farmerId: farmer._id,
        requirementId: draft.wantedReqId,
        productId: draft.wantedProductId,
        quantityOffered: draft.wantedOfferQty,
        pricePerUnit: draft.wantedPricePerUnit,
        message: "Offered via Telephone Assistant",
        source: "voice_call",
      });

      const next = await saveSessionStateAtomic(session, {
        state: "MAIN_MENU",
        data: {},
        invalidStrikes: 0,
        silenceStrikes: 0,
      });
      if (result.ok) {
        await VoiceCallLog.updateOne(
          { _id: callLog._id },
          { $set: { outcome: "completed" } }
        );
      }
      const built = await buildPromptForState(
        next,
        farmer,
        voiceT(lang, result.ok ? "wantedSent" : "wantedFailed")
      );
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    // ---------------- SUMMARY FLOW ----------------
    case "SUMMARY_BROWSE": {
      if (digits === "0") {
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          data: {},
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "9") {
        const built = await buildPromptForState(session, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: session.callId,
            language: lang,
            state: session.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "1") {
        const draft = session.data || {};
        const lines = draft.summaryLines || [];
        const nextCursor = (draft.summaryCursor || 0) + 1;
        if (nextCursor > lines.length) {
          const next = await saveSessionStateAtomic(session, {
            state: "MAIN_MENU",
            data: {},
          });
          const built = await buildPromptForState(
            next,
            farmer,
            voiceT(lang, "summaryEnd")
          );
          return replyAndRecord(
            buildVoiceResponse({
              action: "gather",
              callId: next.callId,
              language: lang,
              state: next.state,
              ...built.meta,
              promptText: built.promptText,
            })
          );
        }
        const next = await saveSessionStateAtomic(session, {
          data: { ...draft, summaryCursor: nextCursor },
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      return replyAndRecord(
        await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
      );
    }

    // ---------------- TRANSPORT FLOW ----------------
    case "TRANSPORT_BROWSE": {
      const draft = session.data || {};
      const orders = draft.transportOrders || [];
      const curOrder = orders[draft.transportIdx || 0];

      if (digits === "0") {
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          data: {},
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "9") {
        const nextIdx = (draft.transportIdx || 0) + 1;
        if (nextIdx >= orders.length) {
          const next = await saveSessionStateAtomic(session, {
            state: "MAIN_MENU",
            data: {},
          });
          const built = await buildPromptForState(
            next,
            farmer,
            voiceT(lang, "transportEmpty")
          );
          return replyAndRecord(
            buildVoiceResponse({
              action: "gather",
              callId: next.callId,
              language: lang,
              state: next.state,
              ...built.meta,
              promptText: built.promptText,
            })
          );
        }
        const next = await saveSessionStateAtomic(session, {
          data: { ...draft, transportIdx: nextIdx },
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "1" && curOrder) {
        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
        tomorrow.setHours(10, 0, 0, 0);
        const next = await saveSessionStateAtomic(session, {
          state: "TRANSPORT_CONFIRM",
          data: {
            ...draft,
            transportOrderId: curOrder.id,
            transportOrderProduct: curOrder.productName,
            transportMethod: "buyer_pickup",
            transportScheduledIso: tomorrow.toISOString(),
            transportDateDisplay: tomorrow.toISOString().slice(0, 10),
          },
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits === "2" && curOrder) {
        const next = await saveSessionStateAtomic(session, {
          state: "TRANSPORT_DELIVERY_DATE",
          data: {
            ...draft,
            transportOrderId: curOrder.id,
            transportOrderProduct: curOrder.productName,
            transportMethod: "farmer_delivery",
          },
          invalidStrikes: 0,
        });
        const built = await buildPromptForState(next, farmer);
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      return replyAndRecord(
        await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
      );
    }

    case "TRANSPORT_DELIVERY_DATE": {
      const parsedDate = parseDayMonthDate(digits);
      if (!parsedDate) {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }
      const next = await saveSessionStateAtomic(session, {
        state: "TRANSPORT_CONFIRM",
        data: {
          ...(session.data || {}),
          transportScheduledIso: parsedDate.toISOString(),
          transportDateDisplay: parsedDate.toISOString().slice(0, 10),
        },
        invalidStrikes: 0,
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    case "TRANSPORT_CONFIRM": {
      if (digits === "2") {
        const next = await saveSessionStateAtomic(session, {
          state: "MAIN_MENU",
          data: {},
        });
        const built = await buildPromptForState(
          next,
          farmer,
          voiceT(lang, "sellCancelled")
        );
        return replyAndRecord(
          buildVoiceResponse({
            action: "gather",
            callId: next.callId,
            language: lang,
            state: next.state,
            ...built.meta,
            promptText: built.promptText,
          })
        );
      }
      if (digits !== "1") {
        return replyAndRecord(
          await handleSilenceOrInvalid(session, farmer, "invalid", callLog)
        );
      }

      const draft = session.data || {};
      const order = await Order.findOne({
        _id: draft.transportOrderId,
        farmerId: farmer._id,
        status: { $nin: ["completed", "cancelled"] },
      }).populate({ path: "buyerId", select: "location" });

      if (order) {
        await proposeOrderCollectionDetails({
          order,
          actorRole: "farmer",
          actorUserId: farmer._id,
          method: draft.transportMethod,
          scheduledAt: new Date(draft.transportScheduledIso),
          place:
            draft.transportMethod === "farmer_delivery"
              ? order.buyerId?.location || farmer.location
              : farmer.location,
          notes: "Proposed via Telephone Assistant",
        });
        await VoiceCallLog.updateOne(
          { _id: callLog._id },
          { $set: { outcome: "completed" } }
        );
      }

      const next = await saveSessionStateAtomic(session, {
        state: "MAIN_MENU",
        data: {},
        invalidStrikes: 0,
      });
      const built = await buildPromptForState(
        next,
        farmer,
        voiceT(lang, order ? "transportSaved" : "sellCancelled")
      );
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }

    default: {
      const next = await saveSessionStateAtomic(session, {
        state: "MAIN_MENU",
        data: {},
      });
      const built = await buildPromptForState(next, farmer);
      return replyAndRecord(
        buildVoiceResponse({
          action: "gather",
          callId: next.callId,
          language: lang,
          state: next.state,
          ...built.meta,
          promptText: built.promptText,
        })
      );
    }
  }
}

export async function processVoiceStatusCallback(parsedStatus) {
  if (!parsedStatus.callId) {
    return { status: 400, payload: { error: "callId is required." } };
  }

  const session = await VoiceSession.findOne({ callId: parsedStatus.callId });
  if (session && session.status === "active") {
    const finalStatus =
      parsedStatus.status === "completed" ? "ended" : "ended";
    await VoiceSession.updateOne(
      { _id: session._id },
      { $set: { status: finalStatus } }
    );
  }

  const existingLog = await VoiceCallLog.findOne({ callId: parsedStatus.callId });
  if (existingLog) {
    const nextOutcome =
      existingLog.outcome === "in_progress"
        ? parsedStatus.status === "completed"
          ? "dropped"
          : parsedStatus.status
        : existingLog.outcome;
    await VoiceCallLog.updateOne(
      { _id: existingLog._id },
      {
        $set: {
          duration: parsedStatus.duration,
          outcome: nextOutcome,
        },
        ...(parsedStatus.errorMsg
          ? { $push: { errors: parsedStatus.errorMsg } }
          : {}),
      }
    );
  }

  return { status: 200, payload: { received: true, callId: parsedStatus.callId } };
}
