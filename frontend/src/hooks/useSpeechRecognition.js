import { useCallback, useEffect, useRef, useState } from "react";

export const SPEECH_LANG_MAP = {
  te: "te-IN",
  hi: "hi-IN",
  en: "en-IN",
};

function getSpeechRecognitionConstructor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function mapRecognitionError(code) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "permission_denied";
    case "audio-capture":
      return "no_microphone";
    case "no-speech":
      return "no_speech";
    case "network":
      return "network";
    case "language-not-supported":
      return "language_not_supported";
    default:
      return "unknown";
  }
}

/**
 * Reusable browser Web Speech API (SpeechRecognition) hook.
 * States: "idle" | "listening" | "processing" | "error"
 */
export function useSpeechRecognition({
  language = "en",
  onTranscript,
  onFinalResult,
  beforeStart,
} = {}) {
  const ctorAvailable = Boolean(getSpeechRecognitionConstructor());
  const [status, setStatus] = useState("idle");
  const [errorCode, setErrorCode] = useState(null);
  const [interimText, setInterimText] = useState("");
  const [unsupportedLanguages, setUnsupportedLanguages] = useState({});

  const recognitionRef = useRef(null);
  const intentionalStopRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const onFinalResultRef = useRef(onFinalResult);
  const beforeStartRef = useRef(beforeStart);
  const statusRef = useRef(status);

  onTranscriptRef.current = onTranscript;
  onFinalResultRef.current = onFinalResult;
  beforeStartRef.current = beforeStart;
  statusRef.current = status;

  const stopRecognition = useCallback((abort = false) => {
    const active = recognitionRef.current;
    if (!active) {
      setStatus((prev) => (prev === "listening" || prev === "processing" ? "idle" : prev));
      setInterimText("");
      return;
    }

    intentionalStopRef.current = true;
    recognitionRef.current = null;
    try {
      if (abort) {
        active.abort();
      } else {
        active.stop();
      }
    } catch {
      // Ignore already stopped recognition errors
    }
    setInterimText("");
    setStatus("idle");
  }, []);

  // If the user switches language while listening/processing, stop cleanly
  useEffect(() => {
    if (statusRef.current === "listening" || statusRef.current === "processing") {
      stopRecognition(true);
    }
    setErrorCode(null);
  }, [language, stopRecognition]);

  // Clean up on unmount so the microphone is never left active
  useEffect(() => {
    return () => {
      const active = recognitionRef.current;
      if (active) {
        intentionalStopRef.current = true;
        recognitionRef.current = null;
        try {
          active.abort();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const startListening = useCallback(() => {
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setStatus("error");
      setErrorCode("unsupported");
      return false;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("error");
      setErrorCode("offline");
      return false;
    }

    // Stop TTS or any prior recognition before listening so app doesn't hear itself
    if (typeof beforeStartRef.current === "function") {
      beforeStartRef.current();
    }

    if (recognitionRef.current) {
      stopRecognition(true);
    }

    const recognition = new RecognitionCtor();
    const bcp47 = SPEECH_LANG_MAP[language] || SPEECH_LANG_MAP.en;

    recognition.lang = bcp47;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalBuffer = "";
    let lastTranscript = "";
    let hadError = false;

    intentionalStopRef.current = false;
    recognitionRef.current = recognition;
    setErrorCode(null);
    setInterimText("");
    setStatus("listening");

    recognition.onresult = (event) => {
      let interim = "";
      let finals = "";

      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const phrase = result?.[0]?.transcript || "";
        if (result.isFinal) {
          finals += phrase;
        } else {
          interim += phrase;
        }
      }

      finalBuffer = finals.trim();
      const combined = [finalBuffer, interim.trim()].filter(Boolean).join(" ").trim();
      lastTranscript = combined;
      setInterimText(combined);

      if (typeof onTranscriptRef.current === "function") {
        onTranscriptRef.current(combined, Boolean(finalBuffer && !interim.trim()));
      }
    };

    recognition.onspeechend = () => {
      if (recognitionRef.current === recognition && !hadError) {
        setStatus("processing");
      }
    };

    recognition.onerror = (event) => {
      const code = event?.error || "unknown";
      if (code === "aborted" && intentionalStopRef.current) {
        return;
      }
      hadError = true;
      const mapped = mapRecognitionError(code);
      if (mapped === "language_not_supported") {
        setUnsupportedLanguages((prev) => ({ ...prev, [language]: true }));
      }
      recognitionRef.current = null;
      setInterimText("");
      setErrorCode(mapped);
      setStatus("error");
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }

      if (hadError) {
        return;
      }

      if (intentionalStopRef.current) {
        intentionalStopRef.current = false;
        setStatus("idle");
        setInterimText("");
        return;
      }

      const finalText = (finalBuffer || lastTranscript || "").trim();
      setInterimText("");
      setStatus("idle");

      if (!finalText) {
        setErrorCode("no_speech");
        setStatus("error");
        return;
      }

      if (typeof onFinalResultRef.current === "function") {
        onFinalResultRef.current(finalText);
      }
    };

    try {
      recognition.start();
      return true;
    } catch {
      recognitionRef.current = null;
      setErrorCode("unknown");
      setStatus("error");
      return false;
    }
  }, [language, stopRecognition]);

  const stopListening = useCallback(() => {
    const active = recognitionRef.current;
    if (!active) {
      setStatus("idle");
      return;
    }
    // Graceful stop allows final buffered transcript to emit via onend
    setStatus("processing");
    try {
      active.stop();
    } catch {
      stopRecognition(true);
    }
  }, [stopRecognition]);

  const clearError = useCallback(() => {
    setErrorCode(null);
    setStatus((prev) => (prev === "error" ? "idle" : prev));
  }, []);

  const isLanguageSupported = useCallback(
    (langCode) => ctorAvailable && !unsupportedLanguages[langCode],
    [ctorAvailable, unsupportedLanguages]
  );

  return {
    isSupported: ctorAvailable,
    status,
    isListening: status === "listening",
    isProcessing: status === "processing",
    errorCode,
    interimText,
    startListening,
    stopListening,
    abortListening: () => stopRecognition(true),
    clearError,
    isLanguageSupported,
  };
}
