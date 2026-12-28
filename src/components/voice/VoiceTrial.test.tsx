import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hush, join, say, type FakeWord } from "@/test/fake-voice";
import { createListener, type Utterance } from "@/lib/voice/listener";
import { VoiceTrial } from "./VoiceTrial";

// jsdom has no microphone: the sounds come in where the hook would deliver them.
let emit: (u: Utterance) => void = () => {};
vi.mock("@/hooks/use-microphone", () => ({
  useMicrophone: (onUtterance: (u: Utterance) => void) => {
    emit = onUtterance;
    return { status: "on", start: vi.fn(), stop: vi.fn(), level: () => null, details: () => null };
  },
}));

const cache = new Map<string, Utterance>();
function utterance(word: FakeWord, seed: number): Utterance {
  const key = word + seed;
  if (!cache.has(key)) {
    const listener = createListener(16000, (u) => cache.set(key, u));
    const tempo = 0.92 + (seed % 5) * 0.04;
    listener.push(join(hush(700), say(word, { seed, tempo }), hush(700)));
  }
  return cache.get(key)!;
}
const speak = (word: FakeWord, seed = 1) => act(() => emit(utterance(word, seed)));
const press = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const teach = () => {
  for (let i = 1; i <= 5; i++) speak("siguiente", i);
  for (let i = 1; i <= 5; i++) speak("anterior", i);
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("VoiceTrial", () => {
  it("asks for five samples of each command before any test", () => {
    render(<VoiceTrial />);
    expect(screen.getByText(/0 de 5/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /en silencio/i })).toBeNull();
    teach();
    expect(screen.getAllByRole("button", { name: /en silencio/i }).length).toBeGreaterThan(0);
  });

  it("warns when both commands sound alike", () => {
    render(<VoiceTrial />);
    for (let i = 1; i <= 10; i++) speak("siguiente", i);
    expect(screen.getByText(/se parecen demasiado/i)).toBeTruthy();
  });

  it("scores a full round of commands", () => {
    render(<VoiceTrial />);
    teach();
    press(/comandos en silencio/i);
    for (let i = 0; i < 20; i++) {
      const asked = screen.getByTestId("prompt").textContent;
      speak(asked === "Siguiente" ? "siguiente" : "anterior", 30 + i);
      // One step each: the pause only starts once the prompt has gone from the screen.
      act(() => vi.advanceTimersByTime(3500));
      act(() => vi.advanceTimersByTime(900));
    }
    expect(screen.queryByTestId("prompt")).toBeNull();
    expect(screen.getByText(/20 de 20/)).toBeTruthy();
  });

  it("counts the steps taken by mistake while nobody gives a command", () => {
    render(<VoiceTrial />);
    teach();
    press(/escucha con la tele/i);
    speak("mundo");
    speak("siguiente", 40);
    act(() => vi.advanceTimersByTime(60_000));
    press(/terminar/i);
    expect(screen.getByText(/1 en 1:00/)).toBeTruthy();
    expect(screen.getByText(/60 por hora/)).toBeTruthy();
  });
});
