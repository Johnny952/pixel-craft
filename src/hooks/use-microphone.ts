import { useCallback, useEffect, useRef, useState } from "react";
import { createListener, type Listener, type Utterance } from "@/lib/voice/listener";

export type MicrophoneStatus =
  | "off"
  | "starting"
  | "on"
  | "denied"
  | "missing"
  | "unsupported"
  | "failed";

/** Sends the sound to the page in pieces of about 20 ms. */
const WORKLET = `registerProcessor("sound", class extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(1024); this.at = 0; }
  process(inputs) {
    const sound = inputs[0][0];
    if (!sound) return true;
    for (const value of sound) {
      this.piece[this.at++] = value;
      if (this.at < this.piece.length) continue;
      this.port.postMessage(this.piece);
      this.at = 0;
    }
    return true;
  }
});`;

/** Listens until stopped or the page is left. The sound is cut into utterances and dropped. */
export function useMicrophone(onUtterance: (u: Utterance) => void) {
  const [status, setStatus] = useState<MicrophoneStatus>("off");
  const handler = useRef(onUtterance);
  useEffect(() => {
    handler.current = onUtterance;
  }, [onUtterance]);
  const close = useRef<(() => void) | null>(null);
  const listener = useRef<Listener | null>(null);
  const details = useRef<Record<string, unknown> | null>(null);

  const stop = useCallback(() => {
    close.current?.();
    close.current = null;
    listener.current = null;
    setStatus("off");
  }, []);

  const start = useCallback(async () => {
    if (close.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
      setStatus("unsupported");
      return;
    }
    setStatus("starting");
    // Created before waiting for permission: some phones only allow it right after a tap.
    const context = new AudioContext();
    let stream: MediaStream | null = null;
    let closed = false;
    close.current = () => {
      closed = true;
      stream?.getTracks().forEach((track) => track.stop());
      if (context.state !== "closed") void context.close();
    };
    try {
      const opened = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false },
      });
      stream = opened;
      if (closed) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
      await context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
      await context.resume();
      if (closed) return;
      const hearing = createListener(context.sampleRate, (u) => handler.current(u));
      const node = new AudioWorkletNode(context, "sound");
      node.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (!closed) hearing.push(event.data);
      };
      // The worklet writes no output, so this is silent; without it some browsers never run it.
      context.createMediaStreamSource(opened).connect(node).connect(context.destination);
      const track = opened.getAudioTracks()[0];
      track?.addEventListener("ended", () => {
        if (closed) return;
        stop();
        setStatus("failed");
      });
      const used = track?.getSettings();
      details.current = {
        sampleRate: context.sampleRate,
        echoCancellation: used?.echoCancellation,
        noiseSuppression: used?.noiseSuppression,
        autoGainControl: used?.autoGainControl,
      };
      listener.current = hearing;
      setStatus("on");
    } catch (error) {
      if (closed) return;
      stop();
      const name = error instanceof DOMException ? error.name : "";
      setStatus(name === "NotAllowedError" ? "denied" : name === "NotFoundError" ? "missing" : "failed");
    }
  }, [stop]);

  useEffect(() => stop, [stop]);

  return {
    status,
    start,
    stop,
    level: () => listener.current?.level() ?? null,
    details: () => details.current,
  };
}
