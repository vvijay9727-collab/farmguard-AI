import { useCallback, useEffect, useRef, useState } from "react";

export const SYNTH_LANG_MAP = {
  te: "te-IN",
  hi: "hi-IN",
  en: "en-IN",
};

function getSpeechSynthesisApi() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  return window.speechSynthesis;
}

/**
 * Strips markdown formatting, emojis, URLs, and symbols so speech output sounds natural.
 */
export function cleanTextForSpeech(rawText) {
  if (!rawText) return "";
  let text = String(rawText);

  // Remove URLs
  text = text.replace(/https?:\/\/\S+/gi, "");
  // Remove markdown code fences / inline backticks / headings / blockquotes / bold/italic markers
  text = text.replace(/```[\s\S]*?```/g, " ");
  text = text.replace(/[`*_~#>|]/g, " ");
  // Remove emojis and pictographs
  text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ");
  // Normalize list bullets & numbered prefixes cleanly
  text = text.replace(/^\s*[-•]\s+/gm, "");
  text = text.replace(/^\s*(\d+)\.\s+/gm, "$1. ");
  // Collapse redundant spaces while keeping line breaks for chunking
  text = text.replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();

  return text;
}

/**
 * Splits long text into natural sentence chunks (<= ~160 chars) to prevent Chrome's
 * long-utterance cutoff bug.
 */
export function splitSpeechChunks(cleanText, maxChunkLen = 160) {
  if (!cleanText) return [];
  const paragraphs = cleanText.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];

  for (const para of paragraphs) {
    // Split on English period/!/?, Hindi danda (।), or Telugu/common end punctuation
    const sentences = para.split(/(?<=[.!?।])\s+/).map((s) => s.trim()).filter(Boolean);

    for (const sentence of sentences) {
      if (sentence.length <= maxChunkLen) {
        chunks.push(sentence);
        continue;
      }
      // Sub-split overly long sentences on commas or word boundaries
      const words = sentence.split(/\s+/);
      let current = "";
      for (const word of words) {
        if (!current) {
          current = word;
        } else if (current.length + 1 + word.length <= maxChunkLen) {
          current += ` ${word}`;
        } else {
          chunks.push(current);
          current = word;
        }
      }
      if (current) chunks.push(current);
    }
  }

  return chunks;
}

/**
 * Selects the best voice matching the requested language ONLY (never substitutes English for Telugu/Hindi).
 */
export function findBestVoice(langCode, voices = []) {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  const targetLocale = (SYNTH_LANG_MAP[langCode] || SYNTH_LANG_MAP.en).toLowerCase();
  const baseLang = (langCode || "en").toLowerCase();

  const exactMatches = voices.filter(
    (v) => (v.lang || "").toLowerCase() === targetLocale
  );
  if (exactMatches.length > 0) {
    return (
      exactMatches.find((v) => /google|natural|neural|india/i.test(v.name || "")) ||
      exactMatches[0]
    );
  }

  const baseMatches = voices.filter((v) => {
    const vLang = (v.lang || "").toLowerCase();
    return vLang === baseLang || vLang.startsWith(`${baseLang}-`);
  });

  if (baseMatches.length > 0) {
    return (
      baseMatches.find((v) => /google|natural|neural/i.test(v.name || "")) ||
      baseMatches[0]
    );
  }

  return null;
}

/**
 * Reusable browser Web Speech API (SpeechSynthesis) hook.
 */
export function useSpeechSynthesis() {
  const synth = getSpeechSynthesisApi();
  const [voices, setVoices] = useState(() => (synth ? synth.getVoices() : []));
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const [errorCode, setErrorCode] = useState(null);
  const [missingVoiceLang, setMissingVoiceLang] = useState(null);

  const sessionRef = useRef(0);
  const activeUtteranceRef = useRef(null);

  useEffect(() => {
    if (!synth) return undefined;

    const loadVoices = () => {
      const list = synth.getVoices();
      if (Array.isArray(list)) {
        setVoices(list);
      }
    };

    loadVoices();

    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", loadVoices);
    } else {
      synth.onvoiceschanged = loadVoices;
    }

    // Brief fallback checks for browsers that populate getVoices() slightly asynchronously
    const t1 = setTimeout(loadVoices, 300);
    const t2 = setTimeout(loadVoices, 1200);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (typeof synth.removeEventListener === "function") {
        synth.removeEventListener("voiceschanged", loadVoices);
      } else if (synth.onvoiceschanged === loadVoices) {
        synth.onvoiceschanged = null;
      }
    };
  }, [synth]);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    activeUtteranceRef.current = null;
    if (synth && (synth.speaking || synth.pending)) {
      try {
        synth.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    setIsSpeaking(false);
    setSpeakingId(null);
  }, [synth]);

  // Stop speaking cleanly when leaving the page
  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      activeUtteranceRef.current = null;
      const api = getSpeechSynthesisApi();
      if (api) {
        try {
          api.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const hasVoiceForLanguage = useCallback(
    (langCode) => {
      const currentVoices = synth ? synth.getVoices() : voices;
      return Boolean(findBestVoice(langCode, currentVoices.length ? currentVoices : voices));
    },
    [synth, voices]
  );

  const speak = useCallback(
    (rawText, { lang = "en", id = "default" } = {}) => {
      if (!synth || typeof window.SpeechSynthesisUtterance !== "function") {
        setErrorCode("unsupported");
        setMissingVoiceLang(null);
        return { ok: false, reason: "unsupported" };
      }

      const wasAlreadyActive = Boolean(synth.speaking || synth.pending);
      stop();
      setErrorCode(null);
      setMissingVoiceLang(null);

      const currentVoices = synth.getVoices();
      const effectiveVoices = currentVoices.length > 0 ? currentVoices : voices;
      const voice = findBestVoice(lang, effectiveVoices);

      if (!voice) {
        setErrorCode("no_voice");
        setMissingVoiceLang(lang);
        return { ok: false, reason: "no_voice" };
      }

      const cleaned = cleanTextForSpeech(rawText);
      const chunks = splitSpeechChunks(cleaned);
      if (chunks.length === 0) {
        return { ok: false, reason: "empty" };
      }

      const mySession = sessionRef.current;
      const bcp47 = voice.lang || SYNTH_LANG_MAP[lang] || SYNTH_LANG_MAP.en;

      setIsSpeaking(true);
      setSpeakingId(id);

      const speakChunk = (index) => {
        if (sessionRef.current !== mySession) return;
        if (index >= chunks.length) {
          setIsSpeaking(false);
          setSpeakingId(null);
          activeUtteranceRef.current = null;
          return;
        }

        const utterance = new window.SpeechSynthesisUtterance(chunks[index]);
        utterance.voice = voice;
        utterance.lang = bcp47;
        utterance.rate = 0.95;
        utterance.pitch = 1;

        // Keep reference alive to prevent premature Chromium GC during long speech
        activeUtteranceRef.current = utterance;

        utterance.onend = () => {
          if (sessionRef.current !== mySession) return;
          speakChunk(index + 1);
        };

        utterance.onerror = (event) => {
          if (sessionRef.current !== mySession) return;
          if (event?.error === "canceled" || event?.error === "interrupted") {
            return;
          }
          setIsSpeaking(false);
          setSpeakingId(null);
          setErrorCode("speak_failed");
        };

        if (synth.paused) {
          try {
            synth.resume();
          } catch {
            // Ignore resume error
          }
        }
        synth.speak(utterance);
      };

      // Avoid Chromium race condition where cancel() suppresses an utterance queued in the same tick
      if (wasAlreadyActive) {
        setTimeout(() => speakChunk(0), 50);
      } else {
        speakChunk(0);
      }
      return { ok: true };
    },
    [synth, voices, stop]
  );

  const clearError = useCallback(() => {
    setErrorCode(null);
    setMissingVoiceLang(null);
  }, []);

  return {
    isSupported: Boolean(synth),
    voices,
    isSpeaking,
    speakingId,
    errorCode,
    missingVoiceLang,
    speak,
    stop,
    clearError,
    hasVoiceForLanguage,
  };
}
