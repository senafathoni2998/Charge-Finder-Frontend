import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../../../i18n";
import { useVoice } from "../useVoice";

class Utterance {
  lang = "";
  voice: unknown = null;
  text: string;
  constructor(text: string) {
    this.text = text;
  }
}

let voices: { lang: string; localService?: boolean }[];
let synth: EventTarget & Record<string, any>;
const said = () => synth.speak.mock.calls.map(([one]: [Utterance]) => one.text);
const install = (value: unknown) =>
  Object.defineProperty(window, "speechSynthesis", { value, configurable: true, writable: true });

beforeEach(async () => {
  localStorage.clear();
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  voices = [{ lang: "en-US" }, { lang: "id-ID", localService: false }, { lang: "id-ID", localService: true }];
  synth = Object.assign(new EventTarget(), {
    speaking: false,
    pending: false,
    getVoices: () => voices,
    speak: vi.fn(),
    cancel: vi.fn(),
  });
  install(synth);
  await i18n.changeLanguage("id");
});
afterEach(async () => {
  vi.unstubAllGlobals();
  install(undefined);
  await i18n.changeLanguage("en");
});

describe("useVoice", () => {
  it("speaks the language of the app, with a voice that needs no internet", () => {
    const { result } = renderHook(() => useVoice());
    act(() => result.current.speak("Belok kiri."));
    const [one] = synth.speak.mock.calls[0];
    expect(one).toMatchObject({ text: "Belok kiri.", lang: "id-ID", voice: voices[2] });
  });

  // Android writes the language in two old ways.
  it.each(["id_ID", "in_ID", "ID-id"])("knows an Indonesian voice called %s", (lang) => {
    voices = [{ lang }];
    const { result } = renderHook(() => useVoice());
    expect(result.current.isAvailable).toBe(true);
    act(() => result.current.speak("Belok kiri."));
    expect(synth.speak.mock.calls[0][0].voice).toBe(voices[0]);
  });

  it("breaks off what is still being said: the newer one matters more", () => {
    const { result } = renderHook(() => useVoice());
    act(() => result.current.speak("satu"));
    expect(synth.cancel).not.toHaveBeenCalled();
    synth.speaking = true;
    act(() => result.current.speak("dua"));
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    expect(said()).toEqual(["satu", "dua"]);
  });

  it("is not available when the phone has no voice for the language", () => {
    voices = [{ lang: "en-US" }];
    const { result } = renderHook(() => useVoice());
    expect(result.current.isAvailable).toBe(false);
    act(() => result.current.speak("Belok kiri."));
    expect(synth.speak).not.toHaveBeenCalled();
  });

  // Chrome loads the list after the page, and some browsers never give one.
  it("tries as long as nobody says which voices there are", () => {
    voices = [];
    const { result } = renderHook(() => useVoice());
    expect(result.current.isAvailable).toBe(true);
    act(() => result.current.speak("Belok kiri."));
    expect(synth.speak.mock.calls[0][0]).toMatchObject({ lang: "id-ID", voice: null });

    voices = [{ lang: "en-US" }];
    act(() => void synth.dispatchEvent(new Event("voiceschanged")));
    expect(result.current.isAvailable).toBe(false);
  });

  it("is quiet when somebody turned it off, also the next time", () => {
    const { result, unmount } = renderHook(() => useVoice());
    synth.speaking = true;
    act(() => result.current.setMuted(true));
    expect(synth.cancel).toHaveBeenCalled();
    act(() => result.current.speak("Belok kiri."));
    expect(synth.speak).not.toHaveBeenCalled();
    unmount();

    const again = renderHook(() => useVoice());
    expect(again.result.current.isMuted).toBe(true);
    act(() => again.result.current.setMuted(false));
    act(() => again.result.current.speak("Belok kiri."));
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });

  // An iPhone lets a page speak only after it did so while somebody tapped it.
  it("says something right away when it is turned on again", () => {
    localStorage.setItem("cf_route_voice_off", "1");
    const { result } = renderHook(() => useVoice());
    result.current.setMuted(false, "Suara menyala.");
    expect(said()).toEqual(["Suara menyala."]);
  });

  it("stops talking when the page is left", () => {
    const { result, unmount } = renderHook(() => useVoice());
    act(() => result.current.speak("Belok kiri."));
    synth.speaking = true;
    unmount();
    expect(synth.cancel).toHaveBeenCalled();
  });

  it("does without in a browser that cannot speak", () => {
    install(undefined);
    const { result } = renderHook(() => useVoice());
    expect(result.current.isAvailable).toBe(false);
    act(() => result.current.speak("Belok kiri."));
  });
});
