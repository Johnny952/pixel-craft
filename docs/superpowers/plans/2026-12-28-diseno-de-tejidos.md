# Diseño de tejidos: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar `/tejidos`, donde se diseña un tejido por vueltas o filas con puntos reales, se ve dibujado, avisa si dejaría de quedar plano y luego se teje paso a paso.

**Architecture:** El diseño guardado es corto (motivo × repeticiones + cambios sueltos). `expand()` lo convierte en la lista completa de puntos con su lugar de anclaje, y dibujo, avisos y pasos leen solo esa lista. La mecánica va en funciones puras en `src/lib/crochet/fabric/`; el canvas y los controles, en `src/components/crochet/fabric/`.

**Tech Stack:** TypeScript, React 19, TanStack Start, zod 3, canvas 2D, IndexedDB, `react-zoom-pan-pinch`, Vitest 4 (jsdom), Bun. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-28-diseno-de-tejidos-design.md`

## Global Constraints

- Todo funciona en el navegador (IndexedDB + JSON); solo los videos necesitan internet.
- Mecánica y orden en `src/lib/crochet`; canvas y controles en `src/components/crochet`.
- El color de la hebra es dato del diseño; los de la interfaz salen de `src/styles.css`.
- Textos en español, de tú. «Plano» siempre se presenta como estimación.
- Ningún aviso bloquea. Cambiar una vuelta nunca modifica otras.
- Límites: 60 vueltas, 10.000 puntos en total, motivo de 1 a 24 puntos con al menos uno que se clava.
- El formato y las claves de los proyectos de cuadrícula no cambian.
- El prototipo es solo referencia: no se copia. Primero la prueba, después el código.
- No editar `src/routeTree.gen.ts` a mano (lo regenera Vite), `supabase/migrations/` ni `drizzle/`.
- Los commits son locales y requieren que Johnny los haya autorizado; `git push`, solo si lo pide. Terminan con las líneas de atribución de la sesión.
- Antes de cada commit: `bunx vitest run`, `bunx tsc --noEmit` y `git diff --check`, los tres sin errores.

## Review Focus

1. Deshacer o bajar repeticiones con un punto seleccionado que ya no existe: la selección se limpia y la página no falla (Tarea 9).
2. Un cambio suelto que deja la vuelta sin ningún punto que se clave: se rechaza con un mensaje y el diseño queda igual (Tarea 4).
3. Deshacer un cambio de diseño después de tejer un rato: no borra notas, tiempo ni avance de vueltas no afectadas (Tarea 7).
4. Un JSON con cambios o avance fuera de rango: los cambios imposibles se rechazan; el avance se acomoda al final del diseño (Tareas 1 y 6).
5. Un diseño grande en un teléfono con pantalla densa: el canvas no supera 4096 px por lado, porque sobre ciertos tamaños el navegador lo deja en blanco (Tarea 8).

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/crochet/fabric/types.ts`, `limits.ts`, `catalogue.ts`, `schema.ts` | Datos, límites, tabla de puntos y validación |
| `src/lib/crochet/fabric/expand.ts` | Diseño → lista completa de puntos |
| `src/lib/crochet/fabric/warnings.ts` | Avisos y cantidad de repeticiones sugerida |
| `src/lib/crochet/fabric/edit.ts` | Crear y modificar diseños |
| `src/lib/crochet/fabric/steps.ts` | Pasos para tejer y avance |
| `src/lib/crochet/fabric/layout.ts` | Geometría, tamaño y punto tocado |
| `src/lib/crochet/fabric/storage.ts` | Lista y guardado de tejidos |
| `src/lib/crochet/fabric/lessons.ts` | Fichas y videos |
| `src/lib/crochet/db.ts` | Acceso a IndexedDB, sacado de `storage.ts` |
| `src/lib/crochet/import-file.ts` | Reconocer qué tipo de archivo se importa |
| `src/hooks/use-fabric.ts` | Estado, autoguardado, deshacer y rehacer |
| `src/components/crochet/fabric/*` | `paint.ts`, `FabricCanvas`, `NewFabric`, `Designer`, `StitchPicker`, `Knitter`, `LessonCard`, `FabricsDialog` |
| `src/routes/tejidos.tsx` | Página |

Las pruebas van junto a cada archivo (`expand.test.ts`, `Designer.test.tsx`…).

---

### Task 1: Datos, tabla de puntos y validación

**Files:** Create `types.ts`, `limits.ts`, `catalogue.ts`, `schema.ts` en `src/lib/crochet/fabric/`. Test: `schema.test.ts`, `catalogue.test.ts`.

**Interfaces — Produces:**

```ts
// types.ts
export type StitchId = "cadena" | "raso" | "bajo" | "medio" | "alto" | "doble"
  | "v" | "abanico" | "picot" | "puff" | "pina";
/** La clave de `changes` es la posición en la vuelta, desde 0, en el orden en que se teje. */
export type Round = { id: string; motif: StitchId[]; repeats: number; changes: Record<string, StitchId> };
export type StepMode = "round" | "group" | "stitch";
/** `done`: pasos mínimos ya hechos en `round`. Terminado = `round === rounds.length`, `done === 0`. */
export type FabricProgress = { mode: StepMode; round: number; done: number };
export type Fabric = {
  kind: "tejido"; version: 1; name: string; shape: "circle" | "rectangle"; color: string;
  gaugeCm: number;       // ancho de un punto bajo; 0.5 de inicio
  stitchHeight: number;  // «Alto de tu punto», 80–125; 100 de inicio
  foundation: number;    // cadenas de base; solo se usa en rectángulos
  rounds: Round[]; progress: FabricProgress; lineNotes?: LineNotes; workedSeconds?: number;
};
// limits.ts
export const MAX_ROUNDS = 60, MAX_STITCHES = 10_000, MAX_MOTIF = 24;
export const FLAT = 0.08, STRONG = 0.15, ZONE_NEIGHBOURS = 4, ZONE_MIN_STITCHES = 8, MIN_SHARED = 4;
// catalogue.ts
export type StitchInfo = { name: string; plural: string; synonyms: string[]; width: number;
  anchored: boolean; leaves: StitchId[]; height: number; startChains: number };
export const STITCHES: Record<StitchId, StitchInfo>;
export const STITCH_IDS: StitchId[];
// schema.ts
export const fabricSchema: z.ZodType<Fabric>;
export function hasAnchored(stitches: StitchId[]): boolean;
```

`leaves` es lo que recibe la vuelta siguiente: `["alto","cadena","alto"]` para V, cinco `"alto"` para el abanico y el propio punto en los demás. `height` = aumentos ÷ 2π (cadena 0,35; raso 0,3).

- [ ] **Step 1: Pruebas**

```ts
it("matches the table in the design", () => {
  const row = (id: StitchId) => { const s = STITCHES[id];
    return [s.width, s.anchored, s.leaves.length, Math.round(s.height * 2 * Math.PI * 10) / 10, s.startChains]; };
  expect(row("bajo")).toEqual([1, true, 1, 6, 1]);
  expect(row("medio")).toEqual([1, true, 1, 8, 2]);
  expect(row("alto")).toEqual([1, true, 1, 12, 3]);
  expect(row("doble")).toEqual([1, true, 1, 18, 4]);
  expect(row("v")).toEqual([3, true, 3, 12, 3]);
  expect(row("abanico")).toEqual([5, true, 5, 12, 3]);
  expect(row("picot")).toEqual([1, true, 1, 6, 1]);
  expect(row("puff")).toEqual([1.5, true, 1, 12, 3]);
  expect(row("pina")).toEqual([1.7, true, 1, 12, 3]);
  expect(STITCHES.cadena).toMatchObject({ width: 1, anchored: false, height: 0.35 });
  expect(STITCHES.raso).toMatchObject({ width: 1, anchored: true, height: 0.3, startChains: 0 });
});
```

`schema.test.ts`, partiendo de un círculo válido de una vuelta de 12 altos: acepta el válido; rechaza 61 vueltas, 0 vueltas, motivo de 25, motivo `["cadena"]`, repeticiones 0 y 1,5, 10.001 puntos en total, color `"rojo"`, `stitchHeight` 79 y 126, `gaugeCm` 0, cambio en la posición `"12"` (hay 0–11), cambios que dejan una vuelta sin puntos que se claven, y un proyecto de cuadrícula (`defaultProject()`). Con `progress: { mode: "stitch", round: 9, done: 40 }` lo acepta y devuelve `{ mode: "stitch", round: 1, done: 0 }`.

- [ ] **Step 2:** `bunx vitest run src/lib/crochet/fabric` → falla: no existen los módulos.
- [ ] **Step 3:** Implementar con las firmas de arriba. Reutilizar `MAX_NAME`, la regla de color y el esquema de notas de `project-schema.ts` (exportarlos si son privados).
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Add the fabric format and the stitch table`.

---

### Task 2: De diseño a puntos

**Files:** Create `src/lib/crochet/fabric/expand.ts`, `src/lib/crochet/fabric/fixtures.ts` (ayudas de prueba). Test: `expand.test.ts`.

**Interfaces — Consumes:** Tarea 1. **Produces:**

```ts
export type Placed = {
  stitch: StitchId; changed: boolean;
  /** Lugar en la vuelta anterior, en el orden en que ESA se tejió. null: cadena o anillo. */
  place: number | null;
  base: "none" | "ring" | "foundation" | "stitch" | "arc";
  sameBase: boolean;  // mismo punto o mismo arco que el anterior que se clava: aumento
  skipped: number;    // puntos saltados antes de este
};
export type ExpandedRound = { stitches: Placed[]; width: number; height: number; available: number;
  leaves: { stitch: StitchId; position: number }[]; leftover: number };
export function expand(f: Fabric): ExpandedRound[];
// fixtures.ts: arma un Fabric válido desde pares [motivo, repeticiones], sin cambios sueltos
export function circle(...rounds: [StitchId[], number][]): Fabric;
export function rect(foundation: number, ...rounds: [StitchId[], number][]): Fabric;
```

`available` es `T`; `width` incluye los cambios sueltos; `height` es la del punto más alto del motivo × `stitchHeight / 100`; `leftover` son los puntos sin usar al final.

Reglas que las pruebas no fijan solas:
- El reparto usa el orden propio de la vuelta: `own = floor((k + 0.5) * T / W)`, con `W` contado en el motivo sin cambios. `sameBase`, `skipped` y `leftover` se calculan con `own`. En rectángulos, al final, `place = T - 1 - own`; en círculos, `place = own`.
- Un cambio que reemplaza a una cadena va en `floor((a + b) / 2)`, con `a` y `b` los lugares de los vecinos que se clavan en el motivo. En un círculo sin vecino a un lado se da la vuelta (`b + T` o `a - T`) y el resultado se limita a `0…T-1`. En una fila sin vecino a un lado se usa el otro.
- Cadenas vecinas de la vuelta anterior forman un solo arco. Al contar saltos no se cuentan los lugares del arco en que se teje ni los del arco del punto anterior.

- [ ] **Step 1: Pruebas**

```ts
it("works the first round into the ring", () => {
  const [r] = expand(circle([["alto"], 12]));
  expect(r.stitches).toHaveLength(12);
  expect(r.stitches.every((s) => s.base === "ring" && s.place === null)).toBe(true);
});
it("spreads increases evenly", () => {
  const r = expand(circle([["alto"], 12], [["alto"], 24]))[1];
  expect(r.stitches.slice(0, 4).map((s) => [s.place, s.sameBase])).toEqual([[0, false], [0, true], [1, false], [1, true]]);
});
it("centres each fan in its space", () => {
  const r = expand(circle([["alto"], 36], [["abanico"], 9]))[1];
  expect(r.stitches.map((s) => s.place)).toEqual([2, 6, 10, 14, 18, 22, 26, 30, 34]);
  expect(r.stitches.map((s) => s.skipped)).toEqual([2, 3, 3, 3, 3, 3, 3, 3, 3]);
  expect(r.leftover).toBe(1);
  expect(r.leaves).toHaveLength(45);
});
it("turns the work between rows", () => {
  const r = expand(rect(10, [["bajo"], 10], [["bajo"], 10]));
  expect(r[0].stitches[0]).toMatchObject({ base: "foundation", place: 9 });
  expect(r[1].stitches.map((s) => s.place)).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  expect(r[1].stitches.every((s) => s.skipped === 0)).toBe(true);
});
it("works into the space made by chains", () => {
  const r = expand(circle([["alto", "cadena", "cadena"], 22], [["pina", "cadena", "alto", "cadena"], 17]))[1];
  expect(r.stitches[0]).toMatchObject({ place: 0, base: "stitch" });
  expect(r.stitches[1]).toMatchObject({ place: null, base: "none" });
  expect(r.stitches[2]).toMatchObject({ place: 2, base: "arc", skipped: 0 });
  expect(r.stitches[4]).toMatchObject({ place: 4, base: "arc", skipped: 1 });
});
```

Además: cambiar un alto por abanico en la posición 5 deja iguales los `place` de todas las demás posiciones y suma 4 a `leaves`; cambiar la cadena de la posición 1 en `["alto","cadena"] × 12` sobre 24 altos le da `floor((1 + 3) / 2) = 2` como lugar; una fila de 60 bajos sobre base 1 y una de 1 bajo sobre base 60 quedan con todos los lugares entre 0 y `T - 1`.

- [ ] **Step 2:** `bunx vitest run src/lib/crochet/fabric/expand.test.ts` → falla.
- [ ] **Step 3:** Implementar `expand`.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Place every stitch of a fabric on the round before it`.

---

### Task 3: Avisos y repeticiones planas

**Files:** Create `src/lib/crochet/fabric/warnings.ts`. Modify `src/lib/crochet/fabric/fixtures.ts` (añadir `DOILY: [StitchId[], number][]`, el tapete, que también usa la Tarea 4). Test: `warnings.test.ts`.

**Interfaces — Consumes:** `expand`, `ExpandedRound`, `limits.ts`. **Produces:**

```ts
export type Warning =
  | { kind: "width"; level: "mild" | "strong"; ratio: number }                    // > 0 sobra, < 0 falta
  | { kind: "zone"; level: "mild" | "strong"; ratio: number; position: number }  // una por cambio
  | { kind: "repeats"; repeats: number; available: number };
export function widthRatio(f: Fabric, e: ExpandedRound[], round: number): number;
export function fabricWarnings(f: Fabric, e?: ExpandedRound[]): Warning[][];
export function warningText(w: Warning): string;
/** Repeticiones para `motif` en `round`, según las vueltas anteriores. */
export function suggestRepeats(f: Fabric, round: number, motif: StitchId[]): number;
```

`DOILY`: `alto`×12; `alto,cadena`×12; `alto`×36; `abanico`×9; `bajo`×54; `alto,cadena,cadena`×22; `pina,cadena,alto,cadena`×17; `bajo`×84; `v`×32; `abanico`×20; `picot,bajo,bajo`×36.

- [ ] **Step 1: Pruebas**

```ts
it("keeps the sample doily within 8 % and flags only the repeats of rounds 6 and 7", () => {
  const f = circle(...DOILY), e = expand(f);
  const ratios = e.map((_, i) => widthRatio(f, e, i));
  expect(Math.max(...ratios.map(Math.abs))).toBeCloseTo(0.074, 3);
  expect(fabricWarnings(f).map((w) => w.map((x) => x.kind)))
    .toEqual([[], [], [], [], [], ["repeats"], ["repeats"], [], [], [], []]);
});
it.each([["alto", 12], ["bajo", 6]] as const)("accepts ten flat rounds of %s", (stitch, by) => {
  const f = circle(...Array.from({ length: 10 }, (_, i): [StitchId[], number] => [[stitch], by * (i + 1)]));
  expect(fabricWarnings(f).flat()).toEqual([]);
});
it("flags the zone around a fan", () => {
  const f = circle([["alto"], 12], [["alto"], 24]); f.rounds[1].changes = { "5": "abanico" };
  const zone = fabricWarnings(f)[1].find((w) => w.kind === "zone");
  expect(zone).toMatchObject({ level: "strong", position: 5 });
  expect(zone!.kind === "zone" && zone!.ratio).toBeCloseTo(4 / 9);
});
it("prefers a count that fits over a flatter one", () => {
  expect(suggestRepeats(circle(...DOILY), 3, ["abanico"])).toBe(9);   // 10 es más plana, pero no calza
  expect(suggestRepeats(circle(...DOILY), 5, ["alto", "cadena", "cadena"])).toBe(22); // ninguna calza
});
```

Además: límites exactos con rectángulos de base 100 y bajos: 108 sin aviso de ancho, 109 y 115 leve, 116 fuerte, 92 sin aviso, 84 fuerte con `ratio` negativo; una manta de 30 × 20 filas de un punto no tiene avisos; una vuelta de 8 puntos con un cambio no avisa por zona y una de 9 sí; en una fila, la zona no da la vuelta por la orilla; un motivo de 24 altos en la primera vuelta sugiere 1; `stitchHeight: 125` hace que 12, 24, 36 altos falten ancho.

Textos: `Se ondula: sobra 11 %`, `Se ahueca: falta 9 %`, `En esta zona se ondula: sobra 44 %`, `En esta zona se ahueca: falta 20 %`, `Las 22 repeticiones no calzan parejo con los 54 puntos de la vuelta anterior`.

- [ ] **Step 2:** `bunx vitest run src/lib/crochet/fabric/warnings.test.ts` → falla.
- [ ] **Step 3:** Implementar. Comparar con `limits.ts` y una tolerancia de `1e-9`. `suggestRepeats` prueba de 1 hasta la primera cantidad que pasa del 8 % y elige: la más plana que calza dentro del 8 %; si no hay, la más plana dentro del 8 %; si no hay, la más cercana. En la primera vuelta todas calzan. En empates, la menor.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Warn when a fabric would stop lying flat`.

---

### Task 4: Crear y modificar

**Files:** Create `src/lib/crochet/fabric/edit.ts`. Test: `edit.test.ts`.

**Interfaces — Consumes:** Tareas 1–3, `uid()` de `defaults.ts`. **Produces:**

```ts
export type Edit = { ok: true; fabric: Fabric; erased: number } | { ok: false; reason: string };
export function newFabric(o: { shape: Fabric["shape"]; stitch: StitchId; rounds: number; foundation: number }): Fabric;
export function sampleDoily(): Fabric;
export function setMotif(f: Fabric, round: number, motif: StitchId[]): Edit;
export function setRepeats(f: Fabric, round: number, repeats: number): Edit;
export function changeStitch(f: Fabric, round: number, position: number, stitch: StitchId, scope: "round" | "repeat" | "one"): Edit;
export function restoreStitch(f: Fabric, round: number, position: number): Edit;
export function addRound(f: Fabric): Edit;
export function duplicateRound(f: Fabric, round: number): Edit;
export function deleteRound(f: Fabric, round: number): Edit;
export function flatten(f: Fabric, round: number): Edit;
export function adjustFrom(f: Fabric, round: number): Edit;
```

Decisiones: `erased` son los cambios sueltos que se pierden; la interfaz avisa o confirma con ese número. Alcance `"round"` deja el motivo en `[stitch]` y conserva la cantidad de puntos (`motivo × repeticiones`). `"repeat"` cambia esa posición del motivo. `"one"` igual al punto del motivo borra el cambio. Si nada cambia se devuelve el mismo objeto `f`. Las operaciones no modifican `f`. La copia de una vuelta recibe un `id` nuevo.

- [ ] **Step 1: Pruebas**

```ts
it("starts with flat rounds", () => {
  const f = newFabric({ shape: "circle", stitch: "alto", rounds: 6, foundation: 30 });
  expect(f.rounds.map((r) => r.repeats)).toEqual([12, 24, 36, 48, 60, 72]);
  expect(f).toMatchObject({ gaugeCm: 0.5, stitchHeight: 100, progress: { mode: "group", round: 0, done: 0 } });
});
it("refuses to leave a round with nothing to hold it", () => {   // Review Focus 2
  const f = circle([["alto"], 1]);
  expect(changeStitch(f, 0, 0, "cadena", "one")).toEqual({ ok: false,
    reason: "La vuelta necesita al menos un punto que se teja en la anterior" });
});
it("says how many single changes a new count erases", () => {
  const f = circle([["alto"], 12], [["alto"], 24]); f.rounds[1].changes = { "3": "abanico", "9": "v" };
  const r = setRepeats(f, 1, 26);
  expect(r).toMatchObject({ ok: true, erased: 2 });
  expect(r.ok && r.fabric.rounds[1].changes).toEqual({});
  expect(Object.keys(f.rounds[1].changes)).toHaveLength(2);
});
it("adjusts outward without touching rounds that are fine", () => {
  const f = circle([["alto"], 12], [["alto"], 30], [["alto"], 36], [["alto"], 60]);
  const r = adjustFrom(f, 1);
  expect(r.ok && r.fabric.rounds.map((x) => x.repeats)).toEqual([12, 24, 36, 48]);
  expect(r.ok && r.fabric.rounds[2]).toBe(f.rounds[2]);
});
```

Además: `sampleDoily()` tiene los motivos y repeticiones de `DOILY` y pasa `fabricSchema`; `addRound` tras 72 altos agrega 84; en rectángulo de base 30, `newFabric` da 30 por fila; los tres alcances de `changeStitch`; `restoreStitch` deja el diseño igual al de antes del cambio y sin aviso; `flatten` sobre una vuelta solo con aviso de zona no la cambia; borrar la única vuelta da «El tejido necesita al menos una vuelta»; la vuelta 61 da «Un tejido puede tener hasta 60 vueltas»; pasar de 10.000 puntos da «Un tejido puede tener hasta 10.000 puntos»; motivo vacío o de 25 da «El motivo puede tener de 1 a 24 puntos».

- [ ] **Step 2:** `bunx vitest run src/lib/crochet/fabric/edit.test.ts` → falla.
- [ ] **Step 3:** Implementar. Una sola función privada comprueba los límites del resultado. `adjustFrom` recalcula en orden y solo toca vueltas con aviso `width` o `repeats`.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Create and edit fabrics round by round`.

---

### Task 5: Pasos para tejer

**Files:** Create `src/lib/crochet/fabric/steps.ts`. Test: `steps.test.ts`.

**Interfaces — Consumes:** `expand`, `STITCHES`. **Produces:**

```ts
export type Atom = { kind: "start" | "climb" | "work" | "join" | "turn"; positions: number[]; text: string };
export type Step = { round: number; from: number; to: number; positions: number[]; text: string }; // átomos [from, to)
export function roundAtoms(f: Fabric, e: ExpandedRound[], round: number): Atom[];
export function currentStep(f: Fabric, e: ExpandedRound[]): Step | null;  // null: terminado
export function moveStep(f: Fabric, e: ExpandedRound[], direction: 1 | -1): FabricProgress;
export function setMode(f: Fabric, e: ExpandedRound[], mode: StepMode): FabricProgress; // al inicio del paso que contiene `done`
export function rewindProgress(before: Fabric, after: Fabric): FabricProgress;
```

Orden de una vuelta:
- **Círculo:** `start` solo en la primera («Haz un anillo mágico»), `climb`, trabajo desde el primer punto que se clava, cadenas iniciales del motivo, `join`.
- **Fila:** `start` solo en la primera («Teje 30 cadenas»), `climb` (cadenas del punto + cadenas iniciales del motivo), trabajo, `turn` salvo en la última.
- Si el primer punto que se clava es `alto` o `doble`, `climb` lleva su posición y ese punto no se repite: «3 cadenas para subir (cuentan como el primer alto)». Si antes hay `n` puntos saltados: «punto raso hasta el 3.º punto; 3 cadenas…» (`n + 1`). En los demás: «1 cadena para subir», y con 0 cadenas no hay `climb`.
- `join`: «Cierra con punto raso en la 3.ª cadena de subir» si reemplazó, o «Cierra con punto raso en el primer punto». Con `leftover > 0`, `join` y `turn` empiezan por «Salta 1; » y siguen en minúscula.

Por grupo se unen los `work` seguidos del mismo punto cuando todos van en la misma base, o cuando cada uno va en el siguiente sin saltos ni aumentos. Los demás tipos van solos. Por vuelta, todos sus átomos forman un paso.

- [ ] **Step 1: Pruebas**

```ts
const texts = (f: Fabric, r: number) => roundAtoms(f, expand(f), r).map((a) => a.text);
it("spells out the first round", () => {
  const t = texts(circle([["alto"], 12]), 0);
  expect(t).toHaveLength(14);
  expect(t.slice(0, 3)).toEqual(["Haz un anillo mágico", "3 cadenas para subir (cuentan como el primer alto)", "alto en el anillo"]);
  expect(t.at(-1)).toBe("Cierra con punto raso en la 3.ª cadena de subir");
});
it("groups increases", () => {
  const f = circle([["alto"], 12], [["alto"], 24]);
  expect(walk(f, "group", 1).slice(0, 3)).toEqual(
    ["3 cadenas para subir (cuentan como el primer alto)", "alto en el mismo punto", "2 altos en el siguiente punto"]);
});
it("tells what to skip", () => {
  const t = texts(circle([["alto"], 36], [["abanico"], 9]), 1);
  expect(t.slice(0, 3)).toEqual(["3 cadenas para subir", "salta 2; abanico en el siguiente", "salta 3; abanico en el siguiente"]);
  expect(t.at(-1)).toBe("Salta 1; cierra con punto raso en el primer punto");
});
```

`walk(f, mode, round)` es una ayuda de la prueba que avanza con `moveStep` y junta los textos de esa vuelta. Además:
- «12 bajos, uno en cada punto» y «11 altos en el anillo» por grupo; «alto en el arco» y «alto en el mismo arco»; «cadena» y «2 cadenas».
- Motivo `["cadena","alto"]`: en círculo la posición 0 va justo antes de `join`; en fila, `climb` dice «4 cadenas para subir (cuentan como el primer alto y 1 cadena)» y lleva las posiciones 0 y 1.
- Por vuelta: «Vuelta 6: 22 × (alto, 2 cadenas)», «Vuelta 1: 12 altos», y con cambios añade « · 1 punto cambiado». En rectángulos dice «Fila».
- En las 11 vueltas del tapete, los átomos de cada vuelta cubren cada posición exactamente una vez, y en los tres modos `moveStep(1)` llega a `round: 11` y `moveStep(-1)` vuelve por los mismos pasos hasta el inicio.
- `rewindProgress`: con avance en la vuelta 5, cambiar la 3 → `{ round: 3, done: 0 }`; cambiar la 7 → igual; cambiar la 5 con `done: 4` → `done: 0`; cambiar nombre, color, `gaugeCm` o `stitchHeight` → igual; cambiar la base de un rectángulo → inicio; agregar una vuelta a uno terminado → queda al inicio de la nueva.

- [ ] **Step 2:** `bunx vitest run src/lib/crochet/fabric/steps.test.ts` → falla.
- [ ] **Step 3:** Implementar. `rewindProgress` busca la primera vuelta cuyo motivo, repeticiones o cambios difieren por índice.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Turn a fabric into steps to crochet`.

---

### Task 6: Guardar, rescatar e importar

**Files:** Create `src/lib/crochet/db.ts`, `src/lib/crochet/fabric/storage.ts`, `src/lib/crochet/import-file.ts`. Modify `src/lib/crochet/storage.ts`, `src/lib/crochet/unsaved.ts`. Test: `fabric/storage.test.ts`, `import-file.test.ts`.

**Interfaces — Consumes:** `fabricSchema`, `installFakeIndexedDB()`. **Produces:**

```ts
// db.ts: `open`, `readwrite` y `read` movidos desde storage.ts sin cambiar su comportamiento; exporta readwrite y read
// unsaved.ts
export function createUnsaved<T>(prefix: string, parse: (raw: unknown) => T): {
  keep(id: string, stored: T, latest: T): void; read(id: string): string | null;
  forget(id: string): void; merge(stored: T, raw: string): T | null };
// fabric/storage.ts
export type FabricSummary = { id: string; name: string; shape: Fabric["shape"]; rounds: number; updated: number };
export function saveFabric(id: string, f: Fabric, activate?: boolean): Promise<void>;
export function loadFabric(): Promise<{ id: string; fabric: Fabric; unreadable: boolean } | { id: null; fabric: null; unreadable: boolean }>;
export function openFabric(id: string): Promise<Fabric | null>;
export function listFabrics(): Promise<FabricSummary[]>;
export function deleteFabric(id: string): Promise<void>;
export function discardUnreadableFabric(): Promise<void>;
export function exportFabric(f: Fabric): void;
export const fabricUnsaved: ReturnType<typeof createUnsaved<Fabric>>; // prefijo "tejido-unsaved:"
// import-file.ts
export type Imported = { kind: "project"; project: Project } | { kind: "fabric"; fabric: Fabric };
export function readImport(file: File): Promise<Imported>; // lanza si no es ninguno; 75 MB como máximo
```

Claves en el mismo almacén `kv`: `tejidos:library`, `tejido:${id}`, `tejidos:unreadable`. Las funciones actuales de `unsaved.ts` siguen con el mismo nombre y tipo, hechas con `createUnsaved("punto-unsaved:", …)`. `merge` devuelve `null` si el texto está dañado o el resultado no es válido, como hoy `withUnsaved`.

- [ ] **Step 1: Pruebas**
  - Guardar un tejido no cambia `library`, `current` ni ninguna clave `project:*` sembrada; `listProjects()` devuelve lo mismo antes y después.
  - Dos tejidos: `loadFabric()` devuelve el activo; borrar el activo deja el otro; lista ordenada por `updated` descendente.
  - Un registro dañado en `tejido:x` activo → `unreadable: true`, se copia a `tejidos:unreadable` y no se borra hasta `discardUnreadableFabric()`.
  - `readImport` devuelve `kind: "fabric"` y `kind: "project"` según el archivo; rechaza `"{"`, `{}` y un tejido con un cambio fuera de rango (Review Focus 4), y en los tres casos la base queda idéntica.
  - Un tejido exportado y vuelto a leer es igual al original.
  - `fabricUnsaved`: guardar, leer, unir y olvidar; con un texto dañado, `merge` devuelve `null` y se abre lo guardado.
- [ ] **Step 2:** `bunx vitest run src/lib/crochet` → fallan solo las nuevas.
- [ ] **Step 3:** Implementar; primero mover a `db.ts` y comprobar que las pruebas actuales de `storage` y `unsaved` pasan sin editarlas.
- [ ] **Step 4:** El mismo comando → todo pasa.
- [ ] **Step 5:** Commit: `Store fabrics apart from grid projects`.

---

### Task 7: Estado con deshacer y rehacer

**Files:** Create `src/hooks/use-fabric.ts`. Test: `src/hooks/use-fabric.test.ts`.

**Interfaces — Consumes:** Tareas 5 y 6; `SaveStatus` de `use-project.ts`. **Produces:**

```ts
export type FabricUpdater = (fn: (f: Fabric) => Fabric) => void;
export function useFabric(): {
  id: string; fabric: Fabric | null; loaded: boolean; choosing: boolean; saved: SaveStatus; unreadable: boolean;
  design: FabricUpdater;  // entra en el historial y ajusta el avance con rewindProgress
  track: FabricUpdater;   // avance, notas y tiempo: no entra en el historial
  undo(): void; redo(): void; canUndo: boolean; canRedo: boolean;
  create(f: Fabric): Promise<boolean>; open(id: string): Promise<boolean>; flush(): Promise<boolean>;
  discardUnreadable(): Promise<void>;
};
```

Mismo comportamiento de guardado que `useProject` (600 ms, guardado y rescate al ocultar o cerrar la página, estado `blocked`, cada diseño bajo su propio id). No se cambia `useProject`. El historial guarda hasta 100 estados, solo en memoria, y se vacía con `create` y `open`. Cambios seguidos de nombre, color o medidas en menos de 600 ms cuentan como uno.

- [ ] **Step 1: Pruebas**
  - Las de guardado, con los mismos casos que `use-project.test.ts`: autoguarda a los 600 ms, `flush` devuelve `false` si falla, rescata al ocultar la página, `blocked` si no se puede leer, el último cambio de un diseño no cae en otro.
  - `design` y `undo` devuelven las vueltas anteriores; `redo` las repone; un `design` nuevo vacía `redo`.
  - Review Focus 3: con avance en la vuelta 2, cambiar la vuelta 5, y luego con `track` avanzar a la 3, poner una nota y sumar 60 s; `undo` restaura la vuelta 5 y conserva avance, nota y segundos.
  - Una función que devuelve el mismo objeto no crea historial ni guarda.
- [ ] **Step 2:** `bunx vitest run src/hooks/use-fabric.test.ts` → falla.
- [ ] **Step 3:** Implementar. `undo` toma del historial todo menos `progress`, `lineNotes` y `workedSeconds`, que vienen del estado actual y pasan por `rewindProgress`.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Keep fabrics saved, with undo and redo`.

---

### Task 8: Dibujo

**Files:** Create `src/lib/crochet/fabric/layout.ts`, `src/components/crochet/fabric/paint.ts`, `src/components/crochet/fabric/FabricCanvas.tsx`. Test: `layout.test.ts`, `paint.test.ts`, `FabricCanvas.test.tsx`.

**Interfaces — Consumes:** `expand`, `Warning`, `Step` (Tarea 5). **Produces:**

```ts
// layout.ts; unidad = ancho de un punto bajo, eje y hacia abajo
export type StitchBox = { round: number; position: number; foot: [number, number]; head: [number, number]; width: number };
export type Layout = { width: number; height: number; boxes: StitchBox[]; bands: { inner: number; outer: number }[] };
export function layoutFabric(f: Fabric, e: ExpandedRound[]): Layout;
export function stitchAt(l: Layout, x: number, y: number): { round: number; position: number } | null;
export function finishedSize(f: Fabric, e: ExpandedRound[]): string;
// paint.ts
export type StitchParts = { posts: { lean: number; bow: number; wraps: number }[]; loops: number; closed: boolean };
export const PARTS: Record<StitchId, StitchParts>;
export function canvasScale(l: Layout, cssWidth: number, dpr: number, zoom: number): number;
export function paintFabric(ctx: CanvasRenderingContext2D, f: Fabric, l: Layout, warnings: Warning[][], scale: number): void;
// FabricCanvas.tsx
export type Selection = { round: number; position: number };
export function FabricCanvas(p: { fabric: Fabric; expanded: ExpandedRound[]; warnings: Warning[][];
  selection?: Selection | null; onSelect?: (s: Selection | null) => void; step?: Step | null }): JSX.Element;
```

Geometría: el círculo empieza arriba y avanza en sentido antihorario; cada punto ocupa un arco proporcional a su ancho; el agujero mide 0,12 y se suma solo al dibujo. La fila 0 va abajo, de derecha a izquierda, y las siguientes alternan. `foot` sale del lugar de anclaje (el centro de lo que dejó ese punto en la vuelta anterior), no de la posición propia.

Dibujo, con [el ejemplo](../../img/prueba-tapete.png) como meta: cada hebra lleva contorno oscuro (ancho × 1,3), cuerpo y brillo (× 0,42), con marcas de torsión cuando mide más de 4 px. Los tonos se derivan del color de la hebra. Postes: medio 1 con 1 lazada; alto 1 con 1; doble 1 con 2; V 2; abanico 5 abiertos; picot, tres bucles; puff, cinco bucles cerrados; piña, cinco postes curvos cerrados. Arriba, la trenza en V. Las vueltas con aviso llevan sombra: radios alternados si se ondula, anillo oscuro si se ahueca.

Dos capas: la base (tejido y avisos) se repinta solo si cambia el diseño o la escala; la superior (selección, paso actual y velo sobre lo pendiente) se repinta en cada paso sin tocar la base. En *Tejer*, `step: null` significa terminado y `undefined`, que no se está tejiendo.

- [ ] **Step 1: Pruebas**

```ts
const size = (f: Fabric) => finishedSize(f, expand(f));
it("measures the doily", () => expect(size(sampleDoily())).toBe("≈ 18 cm de diámetro"));
it("measures a blanket", () => // 30 bajos × 0,5 cm; 20 filas × 6/2π × 0,5 cm
  expect(size(newFabric({ shape: "rectangle", stitch: "bajo", rounds: 20, foundation: 30 }))).toBe("≈ 15 × 10 cm"));
it("finds every stitch by its middle", () => {
  for (const f of [sampleDoily(), newFabric({ shape: "rectangle", stitch: "alto", rounds: 4, foundation: 12 })]) {
    const l = layoutFabric(f, expand(f));
    for (const b of l.boxes)
      expect(stitchAt(l, (b.foot[0] + b.head[0]) / 2, (b.foot[1] + b.head[1]) / 2)).toEqual({ round: b.round, position: b.position });
  }
});
it("never makes a canvas browsers refuse", () => {   // Review Focus 5
  const f = newFabric({ shape: "circle", stitch: "bajo", rounds: 57, foundation: 1 }); // 9.918 puntos
  const l = layoutFabric(f, expand(f));
  expect(Math.max(l.width, l.height) * canvasScale(l, 400, 3, 8)).toBeLessThanOrEqual(4096);
});
```

  Además: en un círculo de 12 altos la posición 3 queda a la izquierda del centro; en una manta, `foot` de la posición 0 está a la derecha en la fila 0 y a la izquierda en la 1; tocar fuera del tejido o en el agujero da `null`; `PARTS` tiene los postes de la lista; `paintFabric` con un contexto falso no usa coordenadas `NaN` en ninguno de los 11 puntos. En `FabricCanvas`: un toque con zoom y desplazamiento selecciona el punto correcto (calcular con `getBoundingClientRect`), un arrastre no selecciona, y cambiar solo `step` no repinta la base.
- [ ] **Step 2:** `bunx vitest run src/lib/crochet/fabric/layout.test.ts src/components/crochet/fabric` → falla.
- [ ] **Step 3:** Implementar. Zoom con `TransformWrapper` y `.view-tools` como en `PatternCanvas.tsx`; botones Alejar, Acercar y «Ver todo». El canvas lleva `role="img"` y una etiqueta con el nombre, las vueltas y el tamaño.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Draw fabrics with yarn, shadow and volume`.

---

### Task 9: Página y Diseñar

**Files:** Create `src/routes/tejidos.tsx`, `src/components/crochet/fabric/NewFabric.tsx`, `Designer.tsx`, `StitchPicker.tsx`, `FabricsDialog.tsx`. Modify `src/styles.css`. Test: `NewFabric.test.tsx`, `Designer.test.tsx`, `src/test/tejidos-route.test.tsx`.

**Interfaces — Consumes:** Tareas 3, 4, 7 y 8. **Produces:**

```ts
export function NewFabric(p: { onCreate: (f: Fabric) => void }): JSX.Element;
export function Designer(p: { fabric: Fabric; design: FabricUpdater; undo(): void; redo(): void; canUndo: boolean; canRedo: boolean }): JSX.Element;
export function StitchPicker(p: { value?: StitchId; onPick: (s: StitchId) => void; anchoredOnly?: boolean }): JSX.Element;
export function FabricsDialog(p: { open: boolean; onOpenChange(o: boolean): void; currentId: string; flush(): Promise<boolean>; onOpenFabric(id: string): Promise<boolean> }): JSX.Element;
// tejidos.tsx: createFileRoute("/tejidos"), búsqueda { etapa?: 0 | 1 } (0 Diseñar, 1 Tejer)
```

La página repite la estructura de `src/routes/index.tsx`: encabezado con tema y ayuda, barra con nombre, estado de guardado, Nuevo, Mis tejidos, Importar y Exportar, avisos de trabajo ilegible o sin guardar, y etapas. Al cambiar de diseño se guarda antes y, si falla, se pregunta. Sin diseño guardado se muestra `NewFabric`: círculo o rectángulo, punto (alto), vueltas (6), ancho en cadenas para rectángulos (30) y «Abrir el tapete de ejemplo».

El panel de `Designer` sigue el boceto del diseño. Abajo se listan todas las vueltas con «✓ Plana (estimado)» o el aviso con icono y texto, y «Agregar vuelta». También van color, ancho del punto y «Alto de tu punto».

- [ ] **Step 1: Pruebas** (`Designer` dentro de una ayuda con estado; `FabricCanvas` real)
  - Crear con los valores iniciales da 6 vueltas de 12 a 72; el rectángulo pide el ancho.
  - Elegir la vuelta 6 en la lista muestra «alto + 2 cadenas» y 22; subir a 25 muestra «Se ondula: sobra 14 %»; «Dejar plana» vuelve a 22.
  - Con un cambio suelto, «Dejar plana» muestra «Se borrará 1 cambio suelto. ¿Continuar?»; cancelar no cambia nada. Cambiar repeticiones a mano no pregunta: muestra «Se borró 1 cambio suelto» con «Deshacer».
  - Con aviso de zona aparece «Volver al punto original» y quita solo ese cambio.
  - Los tres alcances llaman a la operación correcta; en el motivo se agregan, quitan y mueven puntos con botones que tienen nombre accesible.
  - Un `Edit` con `ok: false` muestra su `reason` y no cambia el diseño.
  - Review Focus 1: seleccionar la posición 70, bajar a 12 repeticiones y luego borrar la vuelta; no hay selección y la página sigue funcionando. Igual con deshacer después de agregar una vuelta y seleccionarla.
  - Ctrl+Z y Ctrl+Mayús+Z deshacen y rehacen, salvo dentro de un campo de texto.
  - La ruta: `/tejidos` abre en inicio sin datos y en el diseño guardado con datos; `etapa=9` abre Diseñar; exportar e importar un tejido funciona; un archivo dañado muestra «El archivo no es un tejido válido.» y conserva el diseño.
- [ ] **Step 2:** `bunx vitest run src/components/crochet/fabric src/test/tejidos-route.test.tsx` → falla.
- [ ] **Step 3:** Implementar. La selección se valida contra el diseño en cada render, no con un efecto. Calcular `expand` y `fabricWarnings` una vez por diseño y pasarlos hacia abajo.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Abrir con `bun run dev` a 1280 px y a 390 px, en tema claro y oscuro: comparar el tapete con la imagen de ejemplo, y comprobar que en 390 px el panel queda debajo y no hay desplazamiento horizontal.
- [ ] **Step 6:** Commit: `Add the page to design fabrics`.

---

### Task 10: Tejer

**Files:** Create `src/components/crochet/fabric/Knitter.tsx`. Modify `src/routes/tejidos.tsx`. Test: `Knitter.test.tsx`.

**Interfaces — Consumes:** `currentStep`, `moveStep`, `setMode`, `useStopwatch`, `useWakeLock`, `setLineNote` (clave = `round.id`), `FabricCanvas`. **Produces:** `Knitter(p: { fabric: Fabric; track: FabricUpdater }): JSX.Element`.

- [ ] **Step 1: Pruebas**
  - Muestra el texto del paso y «Vuelta 1 de 6»; Siguiente y Anterior avanzan y vuelven; en el inicio, Anterior está desactivado.
  - Flechas y espacio hacen lo mismo que en `Tracker`, y no actúan dentro de un campo ni sobre un botón con espacio.
  - Cambiar entre Vuelta (o Fila), Grupo y Punto conserva el lugar; se puede saltar a una vuelta.
  - Una nota escrita en la vuelta 3 sigue en ella tras insertar o borrar una vuelta anterior.
  - Al terminar muestra «¡Tejido terminado!» y se detienen el temporizador y la pantalla encendida.
  - Las vueltas con aviso muestran su texto también aquí.
  - Desde el inicio, el tapete llega al final con «Siguiente» en modo grupo.
- [ ] **Step 2:** `bunx vitest run src/components/crochet/fabric/Knitter.test.tsx` → falla.
- [ ] **Step 3:** Implementar con la estructura y las clases de `Tracker.tsx`.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Crochet a fabric step by step`.

---

### Task 11: Aprender los puntos

**Files:** Create `src/lib/crochet/fabric/lessons.ts`, `src/components/crochet/fabric/LessonCard.tsx`. Modify `StitchPicker.tsx`. Test: `lessons.test.ts`, `LessonCard.test.tsx`.

**Interfaces — Produces:**

```ts
export type Video = { id: string; title: string; channel: string; approved: boolean };
export type Lesson = { use: string; steps: string[]; videos: Video[] };
export const LESSONS: Record<StitchId, Lesson>;
export function LessonCard(p: { stitch: StitchId }): JSX.Element;
```

Los videos salen de la tabla de `docs/diseno-de-tejidos.md` (líneas 96–109): los dos primeros de cada punto, **todos con `approved: false`**. Nadie los ha visto completos, así que solo se muestran los que Johnny apruebe; hasta entonces la ficha va sin video.

- [ ] **Step 1: Pruebas**
  - Cada punto tiene uso, de 3 a 7 pasos y como máximo dos videos, con ids de 11 caracteres.
  - La ficha muestra nombre, sinónimos, uso, pasos y un dibujo propio hecho con `paint.ts`.
  - Un video sin aprobar no aparece ni como enlace.
  - Con uno aprobado no hay `iframe` hasta tocar «Ver video»; después apunta a `https://www.youtube-nocookie.com/embed/<id>`. El enlace a YouTube está siempre, con `rel="noreferrer"`.
  - `StitchPicker` abre la ficha de cada punto sin elegirlo.
- [ ] **Step 2:** `bunx vitest run src/lib/crochet/fabric/lessons.test.ts src/components/crochet/fabric/LessonCard.test.tsx` → falla.
- [ ] **Step 3:** Implementar y redactar las fichas en español, con palabras propias.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Add a card to learn each stitch`.

---

### Task 12: Entradas, archivo equivocado y sin conexión

**Files:** Modify `src/routes/index.tsx`, `src/routes/tejidos.tsx`, `src/components/crochet/Welcome.tsx`, `src/lib/offline/render-service-worker.ts`, `src/lib/offline/service-worker.js`. Test: `src/test/index-route.test.tsx`, `src/test/tejidos-route.test.tsx`, `src/lib/offline/service-worker.test.ts`. La bienvenida se prueba en `index-route.test.tsx`.

**Interfaces — Consumes:** `readImport`, `saveFabric`, `saveProject`, `uid`. **Produces:** `Welcome` recibe además `onFabric: () => void`.

- [ ] **Step 1: Pruebas**
  - El encabezado de `/` enlaza a `/tejidos` y el de `/tejidos` a `/`; la bienvenida tiene la tercera opción «Diseñar un tejido».
  - Importar un tejido en `/` muestra «Este archivo es un tejido.» con «Abrir en Tejidos»; no cambia el proyecto abierto; al aceptar, guarda lo actual, crea el tejido y va a `/tejidos`. Al revés, «Este archivo es un patrón de cuadrícula.» con «Abrir en Patrones».
  - `offlineFiles` incluye `/tejidos`, `/tejidos?etapa=0` y `/tejidos?etapa=1` después de las de `/`.
  - Sin conexión, `/tejidos` y `/tejidos?etapa=1` responden con su propia página, `/` con la suya, y `/otra-pagina` sigue sin tocarse.
- [ ] **Step 2:** `bunx vitest run src/test src/lib/offline src/components/crochet` → fallan las nuevas.
- [ ] **Step 3:** Implementar. En el service worker, atender navegaciones a `/` y `/tejidos`, cada una con su propia página de respaldo.
- [ ] **Step 4:** El mismo comando → pasa.
- [ ] **Step 5:** Commit: `Reach fabrics from the home page and without a connection`.

---

### Task 13: Comprobación final

**Files:** Modify `docs/diseno-de-tejidos.md` (la sección «Formas de construirlo (sin decidir)» pasa a decir qué se eligió y qué quedó hecho). Create `src/lib/crochet/fabric/doily.test.ts`.

- [ ] **Step 1:** Prueba: partiendo de `newFabric` con 1 vuelta y usando solo las operaciones de `edit.ts` se llega a las vueltas de `sampleDoily()` (comparar motivo y repeticiones).
- [ ] **Step 2:** `bunx vitest run && bunx tsc --noEmit && git diff --check && NITRO_PRESET=node-server bun run build` → todo sin errores.
- [ ] **Step 3:** Con la versión compilada en un puerto libre, en Chrome: crear el tapete desde la interfaz; tejerlo hasta el final; cambiar un alto por abanico, ver el aviso y deshacerlo; recargar justo después de un cambio y ver que sigue; abrir un proyecto de cuadrícula hecho antes; recargar `/tejidos` sin conexión.
- [ ] **Step 4:** Medir con `performance.now()` desde el clic hasta el segundo `requestAnimationFrame` al cambiar un punto en un diseño de unos 2.000: 10 veces, todas bajo 300 ms. Anotar el resultado en el documento. El teléfono queda como «sin medir».
- [ ] **Step 5:** Commit: `Record how the fabric designer was built and checked`.

**Queda para Johnny:** ver y aprobar los videos, probarlo en un teléfono y tejer muestras para ajustar `limits.ts` y la tabla de puntos.
