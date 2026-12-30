import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const MUTED_KEY = "cf_route_voice_off";
const LANGUAGES = { id: "id-ID", en: "en-GB" };

const readMuted = () => {
  try {
    return localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
};

const keepMuted = (isMuted: boolean) => {
  try {
    if (isMuted) localStorage.setItem(MUTED_KEY, "1");
    else localStorage.removeItem(MUTED_KEY);
  } catch {
    // It is remembered until the page is closed.
  }
};

/** "id_ID" and "in_ID" are Indonesian as well: Android has older names for it. */
const languageOf = ({ lang }: SpeechSynthesisVoice) => {
  const [language] = lang.toLowerCase().split(/[-_]/);
  return language === "in" ? "id" : language;
};

const synthesis = () =>
  typeof window === "undefined" ? undefined : window.speechSynthesis;

/** Says things out loud, in the language of the app. */
export function useVoice() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage === "en" ? "en" : "id";
  const [voices, setVoices] = useState(() => synthesis()?.getVoices() ?? []);
  const [isMuted, setIsMuted] = useState(readMuted);
  // Chrome forgets a sentence that nobody holds on to, in the middle of it.
  const speaking = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = useCallback(() => {
    const synth = synthesis();
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
  }, []);

  useEffect(() => {
    const synth = synthesis();
    if (!synth) return;
    // The list can come after the page.
    const onVoices = () => setVoices(synth.getVoices());
    onVoices();
    synth.addEventListener?.("voiceschanged", onVoices);
    return () => {
      synth.removeEventListener?.("voiceschanged", onVoices);
      stop();
    };
  }, [stop]);

  const fitting = voices.filter((voice) => languageOf(voice) === language);
  const voice = fitting.find(({ localService }) => localService) ?? fitting[0] ?? null;
  // Without a list nobody knows, and then it is worth trying.
  const isAvailable = Boolean(synthesis()) && (!voices.length || Boolean(voice));

  const say = useCallback(
    (text: string) => {
      const synth = synthesis();
      if (!synth || !isAvailable || !text) return;
      stop();
      const sentence = new SpeechSynthesisUtterance(text);
      sentence.lang = LANGUAGES[language];
      sentence.voice = voice;
      speaking.current = sentence;
      synth.speak(sentence);
    },
    [isAvailable, language, stop, voice],
  );
  const speak = useCallback(
    (text: string) => {
      if (!isMuted) say(text);
    },
    [isMuted, say],
  );

  /**
   * `text` is said when the voice is turned on. An iPhone lets a page speak only after it
   * did so while somebody tapped it.
   */
  const setMuted = useCallback(
    (next: boolean, text = "") => {
      if (next) stop();
      else say(text);
      keepMuted(next);
      setIsMuted(next);
    },
    [say, stop],
  );

  return { isAvailable, isMuted, setMuted, speak };
}
