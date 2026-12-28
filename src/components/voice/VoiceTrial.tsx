import { useEffect, useRef, useState } from "react";
import { Copy, Mic, MicOff, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/crochet/ui";
import { useMicrophone, type MicrophoneStatus } from "@/hooks/use-microphone";
import { useWakeLock } from "@/hooks/use-wake-lock";
import type { Utterance } from "@/lib/voice/listener";
import {
  COMMANDS,
  recognise,
  train,
  type Command,
  type Model,
  type Problem,
  type Recognition,
} from "@/lib/voice/recognise";
import { shuffledPrompts, summarise, type Noise, type Trial } from "@/lib/voice/trial";

const SAMPLES = 5;
const PROMPTS_EACH = 10;
/** Time to say each command; the pause lets a late word count for the prompt it answers. */
const PROMPT_MS = 3500;
const PAUSE_MS = 900;

const names: Record<Command, string> = { next: "Siguiente", previous: "Anterior" };
const places: Record<Noise, string> = { quiet: "en silencio", tv: "con la tele" };
const micProblems: Partial<Record<MicrophoneStatus, string>> = {
  denied: "El navegador no tiene permiso para usar el micrófono. Actívalo en los ajustes del sitio y vuelve a intentarlo.",
  missing: "No se encontró ningún micrófono.",
  unsupported: "Este navegador no permite usar el micrófono aquí. Abre la página con https.",
  failed: "El micrófono dejó de funcionar. Vuelve a encenderlo.",
};

type Samples = Record<Command, Utterance[]>;
const noSamples = (): Samples => ({ next: [], previous: [] });

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function problemText(problem: Problem): string {
  return problem.kind === "alike"
    ? "Los dos comandos se parecen demasiado. Prueba con palabras más distintas."
    : `Alguna muestra de «${names[problem.command]}» no se parece a las demás. Quizá se coló un ruido.`;
}

/** Only numbers: how close each sound was, never the sound. */
function report(model: Model, trials: Trial[], microphone: Record<string, unknown> | null): string {
  const round = (n: number) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);
  const event = ({ command, scores }: Recognition) => ({
    command,
    next: round(scores.next),
    previous: round(scores.previous),
  });
  return JSON.stringify({
    microphone,
    limits: { next: round(model.limits.next), previous: round(model.limits.previous) },
    sampleMs: {
      next: model.samples.next.map((s) => s.length * 10),
      previous: model.samples.previous.map((s) => s.length * 10),
    },
    problems: model.problems,
    trials: trials.map((t) =>
      t.kind === "idle"
        ? { ...t, heard: t.heard.map(event) }
        : { ...t, prompts: t.prompts.map((p) => ({ asked: p.asked, heard: p.heard.map(event) })) },
    ),
  });
}

function Meter({ level }: { level: () => { db: number; room: number } | null }) {
  const bar = useRef<HTMLDivElement>(null);
  const read = useRef(level);
  useEffect(() => {
    read.current = level;
  });
  useEffect(() => {
    const timer = setInterval(() => {
      const db = read.current()?.db ?? -80;
      if (bar.current) bar.current.style.width = `${Math.max(0, Math.min(100, ((db + 80) / 70) * 100))}%`;
    }, 60);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
      <div ref={bar} className="h-full bg-primary" style={{ width: 0 }} />
    </div>
  );
}

function Result({ trial }: { trial: Trial }) {
  if (trial.kind === "idle") {
    const { false: mistakes, perHour } = summarise(trial);
    return (
      <li>
        <strong>Escucha {places[trial.noise]}:</strong> avances por error, {mistakes} en {clock(trial.seconds)}
        {perHour !== null && ` (${Math.round(perHour)} por hora)`}
      </li>
    );
  }
  const { asked, right, wrong, missed, repeated } = summarise(trial);
  return (
    <li>
      <strong>Comandos {places[trial.noise]}:</strong> aciertos, {right} de {asked}. Confundidos: {wrong}. No
      reconocidos: {missed}.{repeated > 0 && ` Pasos de más: ${repeated}.`}
    </li>
  );
}

export function VoiceTrial() {
  const [samples, setSamples] = useState(noSamples);
  const [model, setModel] = useState<Model | null>(null);
  const [running, setRunning] = useState<Trial | null>(null);
  const [order, setOrder] = useState<Command[]>([]);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState<Trial[]>([]);
  const [last, setLast] = useState<Recognition | null>(null);

  const mic = useMicrophone((sound) => {
    if (!model) {
      const command = COMMANDS.find((c) => samples[c].length < SAMPLES);
      if (!command) return;
      const next = { ...samples, [command]: [...samples[command], sound] };
      setSamples(next);
      if (COMMANDS.every((c) => next[c].length >= SAMPLES)) setModel(train(next));
      return;
    }
    const heard = recognise(model, sound);
    setLast(heard);
    setRunning((trial) => {
      if (!trial) return trial;
      if (trial.kind === "idle") return { ...trial, heard: [...trial.heard, heard] };
      return {
        ...trial,
        prompts: trial.prompts.map((p, i) =>
          i === trial.prompts.length - 1 ? { ...p, heard: [...p.heard, heard] } : p,
        ),
      };
    });
  });
  const on = mic.status === "on";
  useWakeLock(on);

  const finish = (trial: Trial) => {
    setDone((list) => [...list.filter((t) => t.kind !== trial.kind || t.noise !== trial.noise), trial]);
    setRunning(null);
    setPaused(false);
  };

  const asking = running?.kind === "commands" ? running.prompts.length : 0;
  useEffect(() => {
    if (!asking || !on) return;
    const timer = setTimeout(() => setPaused(true), PROMPT_MS);
    return () => clearTimeout(timer);
  }, [asking, on]);
  useEffect(() => {
    if (!paused || running?.kind !== "commands") return;
    const timer = setTimeout(() => {
      const asked = order[running.prompts.length];
      if (!asked) return finish(running);
      setPaused(false);
      setRunning({ ...running, prompts: [...running.prompts, { asked, heard: [] }] });
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [paused, running, order]);

  const idle = running?.kind === "idle";
  useEffect(() => {
    if (!idle || !on) return;
    const from = Date.now();
    let counted = 0;
    const timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - from) / 1000);
      const more = seconds - counted;
      counted = seconds;
      setRunning((t) => (t?.kind === "idle" ? { ...t, seconds: t.seconds + more } : t));
    }, 1000);
    return () => clearInterval(timer);
  }, [idle, on]);

  const startCommands = (noise: Noise) => {
    const prompts = shuffledPrompts(PROMPTS_EACH);
    setOrder(prompts);
    setPaused(false);
    setRunning({ kind: "commands", noise, prompts: prompts.slice(0, 1).map((asked) => ({ asked, heard: [] })) });
  };
  const restart = () => {
    setSamples(noSamples());
    setModel(null);
    setDone([]);
    setLast(null);
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Resultados copiados");
    } catch {
      toast.error("No se pudo copiar. Ábrelos abajo y cópialos a mano.");
    }
  };

  const teaching = model ? undefined : COMMANDS.find((c) => samples[c].length < SAMPLES);
  const results = model && done.length > 0 ? report(model, done, mic.details()) : null;

  return (
    <div className="mx-auto max-w-xl space-y-6 p-5">
      <header className="space-y-2">
        <h1 className="text-2xl">Prueba de voz</h1>
        <p className="text-sm text-muted-foreground">
          Mide si la app distinguiría tus comandos mientras tejes. El sonido se analiza en este dispositivo y no se
          guarda ni se envía. Al cerrar la página se borra todo.
        </p>
      </header>

      <Section title="Micrófono">
        {on ? (
          <>
            <Meter level={mic.level} />
            <Button variant="outline" onClick={mic.stop}><MicOff />Apagar micrófono</Button>
          </>
        ) : (
          <Button onClick={() => void mic.start()} disabled={mic.status === "starting"}><Mic />Encender micrófono</Button>
        )}
        {micProblems[mic.status] && <p role="alert" className="text-sm text-destructive">{micProblems[mic.status]}</p>}
      </Section>

      {on && teaching && (
        <Section title="Enseña tus comandos">
          <p>
            Di la palabra que quieras usar para <strong>«{names[teaching]}»</strong>, siempre la misma. Espera un segundo
            entre una y otra.
          </p>
          <p className="text-3xl tabular-nums" aria-live="polite">{samples[teaching].length} de {SAMPLES}</p>
          <Button variant="ghost" size="sm" onClick={() => setSamples((s) => ({ ...s, [teaching]: [] }))}>
            <RotateCcw />Repetir estas muestras
          </Button>
        </Section>
      )}

      {model && !running && (
        <Section title="Pruebas">
          {model.problems.map((p) => <p key={problemText(p)} role="alert" className="text-sm text-destructive">{problemText(p)}</p>)}
          {on && (
            <>
              <p className="text-sm text-muted-foreground">
                Di algo para ver qué entiende: <strong>{last ? (last.command ? names[last.command] : "nada reconocido") : "…"}</strong>
              </p>
              <p className="text-sm">Comandos: di en voz alta la palabra que aparezca. Dura minuto y medio.</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => startCommands("quiet")}>Comandos en silencio</Button>
                <Button onClick={() => startCommands("tv")}>Comandos con la tele</Button>
              </div>
              <p className="text-sm">Escucha: teje o charla sin decir los comandos, al menos 5 minutos.</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setRunning({ kind: "idle", noise: "quiet", seconds: 0, heard: [] })}>Escucha en silencio</Button>
                <Button variant="secondary" onClick={() => setRunning({ kind: "idle", noise: "tv", seconds: 0, heard: [] })}>Escucha con la tele</Button>
              </div>
            </>
          )}
          <Button variant="ghost" size="sm" onClick={restart}><RotateCcw />Grabar los comandos de nuevo</Button>
        </Section>
      )}

      {running?.kind === "commands" && (
        <Section title={`Comandos ${places[running.noise]}`}>
          <p className="py-8 text-center text-5xl" data-testid="prompt" aria-live="assertive">
            {paused ? "…" : names[running.prompts[running.prompts.length - 1]!.asked]}
          </p>
          <p className="text-center text-sm text-muted-foreground">{running.prompts.length} de {order.length}</p>
          <Button variant="outline" onClick={() => { setRunning(null); setPaused(false); }}>Cancelar</Button>
        </Section>
      )}

      {running?.kind === "idle" && (
        <Section title={`Escucha ${places[running.noise]}`}>
          <p className="text-3xl tabular-nums">{clock(running.seconds)}</p>
          <p>Avances por error: {summarise(running).false}</p>
          <Button onClick={() => finish(running)}>Terminar</Button>
        </Section>
      )}

      {results && !running && (
        <Section title="Resultados">
          <ul className="space-y-2 text-sm">{done.map((t) => <Result key={t.kind + t.noise} trial={t} />)}</ul>
          <Button onClick={() => void copy(results)}><Copy />Copiar resultados</Button>
          <details className="text-xs">
            <summary>Ver los datos</summary>
            <pre className="whitespace-pre-wrap break-all">{results}</pre>
          </details>
        </Section>
      )}
    </div>
  );
}
