# Móvil primero: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que todo el recorrido (menú, crear, retocar y tejer) se use cómodo con una mano en el celular, sin perder nada de lo que hoy ofrece el escritorio ni de lo ya guardado.

**Architecture:** Un marco común (`WorkShell`) pone barra, pasos, dibujo y controles, y las dos rutas le entregan pantallas por paso. La lógica nueva (qué se teje ahora, qué se puede seguir, si hay que recalcular) vive en funciones puras de `src/lib/crochet`; los componentes solo la muestran. Cada entrega deja la app funcionando: los pasos aún no rehechos muestran la pantalla actual.

**Tech Stack:** TypeScript, React 19, TanStack Start/Router, zod 3, canvas 2D, IndexedDB, Web Worker, Vitest 4 (jsdom), Bun, Node 24. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-28-movil-primero-design.md`. El boceto `docs/superpowers/specs/2026-12-28-movil-primero/recorrido.html` manda en Menú, Vueltas y Tejer.

## Global Constraints

- Celular = ancho menor de 900 px **o** alto menor de 500 px: `(max-width: 899px), (max-height: 499px)`.
- La página nunca se desplaza: `100dvh`, respetando muesca y barra inferior. Las listas largas se desplazan dentro de su caja.
- Debe caber en 360×640 y 360×560; al faltar alto se achica el dibujo, nunca los botones. Acostado: dibujo a la izquierda, controles a la derecha.
- Todo lo que se toca mide al menos 44×44 px y no se superpone. Texto de 14 px o más; campos de 16 px. El teclado no tapa el campo activo.
- Textos en español, de tú, con las frases exactas del diseño.
- Mecánica en `src/lib/crochet`; canvas y controles en `src/components/crochet`; colores de interfaz solo desde `src/styles.css`.
- Límites de siempre: 60 vueltas, 10.000 puntos, motivo de 1 a 24.
- Los proyectos guardados y los archivos exportados con la versión actual abren con su avance, notas y tiempo. Todo campo guardado nuevo es opcional.
- Nada en la nube. No editar `src/routeTree.gen.ts` a mano (lo regenera Vite), ni `supabase/migrations/`, ni `drizzle/`.
- Antes de cada commit: `bunx vitest run`, `bunx tsc --noEmit` y `git diff --check`, sin errores.
- Commits locales en `movil-primero`, con las líneas de atribución de la sesión. `git push` solo si Johnny lo pide.

## Review Focus

1. Un proyecto guardado antes de esta versión, con retoques o avance, se abre en Colores: el patrón no cambia hasta que la persona toca "Actualizar" (Tarea 13).
2. La persona mueve un ajuste dos veces seguidas y la primera respuesta llega después: queda el resultado de la segunda (Tarea 14).
3. El botón atrás del celular con una hoja abierta cierra la hoja; no sale ni pierde nada (Tarea 2).
4. Al pintar, apoyar un segundo dedo mueve la vista y no deja puntos pintados a medias (Tarea 17).
5. Un enlace viejo, un `paso` que no existe o abrir sin conexión llevan a una pantalla válida (Tarea 9).

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/hooks/use-phone.ts` | Saber si es celular |
| `scripts/phone-check.mjs` | Medir las pantallas en un Chrome real |
| `src/components/crochet/shell/` | `WorkShell`, `StepBar`, `Sheet`, `useSheet`, `useTheme`, `useWorkGuard` |
| `src/lib/crochet/knitting.ts` | Qué se teje ahora, en ambos modos |
| `src/components/crochet/knitting/` | `KnittingScreen`, `InstructionBox`, `KnittingSheet` |
| `src/lib/crochet/works.ts` | Lista única de guardados y "Seguir tejiendo" |
| `src/lib/crochet/thumbnail.ts` | Dibujo pequeño de cada guardado |
| `src/lib/crochet/routes.ts` | Pasos de cada modo y enlaces viejos |
| `src/routes/index.tsx`, `imagen.tsx`, `tejidos.tsx` | Menú, modo imagen, modo punto por punto |
| `src/components/crochet/menu/` | `MainMenu`, `SavedWorks` |
| `src/components/crochet/fabric/useRoundEditor.ts` | Edición de vueltas, sin pantalla |
| `src/components/crochet/fabric/{StartStep,RoundsStep,RoundList,MeasureStep}.tsx` | Pasos de punto por punto |
| `src/lib/crochet/recalculation.ts` | Decidir si el patrón está al día |
| `src/components/crochet/image/` | `useAutoCompile`, `useRetouch`, `PhotoStep`, `SizeStep`, `ColorsStep`, `RetouchStep`, `ColorSheet`, `UpdateNotice`, `gestures.ts` |

---

## Entrega 1: la base

### Task 1: Reglas de celular y medidor de pantallas

**Files:**
- Create: `src/hooks/use-phone.ts`, `scripts/phone-check.mjs`
- Modify: `src/routes/__root.tsx:86`, `src/styles.css`
- Test: `src/hooks/use-phone.test.tsx`, `scripts/phone-check.test.mjs`

**Interfaces:**
- Produces: `PHONE_QUERY: string` y `usePhone(): boolean` (`false` en el servidor; se actualiza al girar). Clases CSS `.work-shell`, `.work-bar`, `.work-steps`, `.work-canvas`, `.work-controls`.
- Produces: `SCREENS`, `STEPS: {name, path, seed?, act?, pending?}[]`, `problems(report): string[]`. `seed` es el nombre de un archivo de ejemplo que se importa; `act` es JavaScript que corre en la página antes de medir; `pending: true` informa sin fallar.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// use-phone.test.tsx, con matchMedia simulado
it("usa el ancho o el alto", () => expect(PHONE_QUERY).toBe("(max-width: 899px), (max-height: 499px)"));
it("cambia al girar", () => { /* emitir change con matches=true */ expect(result.current).toBe(true); });
```

```js
// phone-check.test.mjs
const clean = { page: { width: 360, height: 640, scrollWidth: 360, scrollHeight: 640 }, targets: [], texts: [], fields: [] };
const box = (name, x, y, width, height) => ({ name, x, y, width, height });
expect(problems(clean)).toEqual([]);
expect(problems({ ...clean, page: { ...clean.page, scrollHeight: 700 } })).toEqual(["La página se desplaza: 700 de 640 px de alto"]);
expect(problems({ ...clean, targets: [box("Girar", 0, 0, 43, 44)] })).toEqual(["«Girar» mide 43×44"]);
expect(problems({ ...clean, targets: [box("A", 0, 0, 44, 44), box("B", 40, 0, 44, 44)] })).toEqual(["«A» y «B» se superponen"]);
expect(problems({ ...clean, texts: [{ name: "Vuelta", size: 13 }] })).toEqual(["«Vuelta» tiene texto de 13 px"]);
expect(problems({ ...clean, fields: [{ name: "Nombre", size: 14 }] })).toEqual(["El campo «Nombre» tiene texto de 14 px"]);
expect(SCREENS).toEqual([[360, 560], [360, 640], [390, 844], [844, 390]]);
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/hooks/use-phone.test.tsx scripts/phone-check.test.mjs`. Expected: FAIL, los módulos no existen.
- [ ] **Step 3: Implementar `usePhone`** con `useSyncExternalStore` sobre `matchMedia`.
- [ ] **Step 4: Implementar `phone-check.mjs`.** Abre `/usr/bin/google-chrome --headless=new` con perfil temporal, habla por CDP con el `WebSocket` de Node, emula cada pantalla con toque y recorre `STEPS`. Uso: `node scripts/phone-check.mjs --url URL [--step nombre] [--shots carpeta]`. Un objetivo es todo `button, a[href], input, select, [role=button], [role=tab], [role=slider]` visible, incluida la zona de toque de su `label`; se ignoran los ocultos por el desplazamiento de su caja. Sale con 1 si un paso sin `pending` tiene problemas. Cierra solo el Chrome que abrió. Pasos iniciales, todos `pending`: `/`, `/?phase=1`, `/?phase=2`, `/tejidos`, `/tejidos?etapa=1`.
- [ ] **Step 5: Marco en CSS.** `viewport-fit=cover` en `__root.tsx:86`. `.work-shell`: `height:100dvh; overflow:hidden`, rejilla con barra de 52 px, pasos, dibujo `minmax(0,1fr)` y controles; relleno con `env(safe-area-inset-*)`. Con `(max-height:499px)`: dos columnas, dibujo a la izquierda.
- [ ] **Step 6: Verlas pasar.** Run: la orden del paso 2, Expected: PASS. Luego `bun run build`, `PORT=4921 HOST=127.0.0.1 node scripts/start.mjs` en segundo plano y `node scripts/phone-check.mjs --url http://127.0.0.1:4921`. Expected: informe de los cinco pasos en cuatro pantallas y salida 0. Detener solo ese servidor; el 4920 no se toca.
- [ ] **Step 7: Commit** `Measure the app on real phone screens`.

### Task 2: Marco común, hojas y salida segura

**Files:**
- Create: `src/components/crochet/shell/{WorkShell,StepBar,Sheet}.tsx`, `shell/{useSheet,useTheme,useWorkGuard}.ts`
- Modify: `src/routes/index.tsx`, `src/routes/tejidos.tsx`
- Test: `shell/WorkShell.test.tsx`, `shell/useSheet.test.tsx`, `shell/useWorkGuard.test.tsx`; siguen pasando `src/test/{index-route,tejidos-route,app-routing}.test.tsx`

**Interfaces:**
- Consumes: `usePhone()`.
- Produces:
```ts
type StepItem<S extends string> = { id: S; label: string; disabled?: string }; // disabled = por qué
WorkShell<S>(props: { name: string; status: SaveStatus; onBack(): void; steps?: StepItem<S>[]; step?: S;
  onStep?(step: S): void; undo?: { run(): void; can: boolean }; onMore?(): void; progress?: number;
  canvas: ReactNode; controls: ReactNode; aside?: ReactNode; children?: ReactNode }): JSX.Element
Sheet(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): JSX.Element
useSheet(name: string): { open: boolean; show(): void; close(after?: () => void): void }
useTheme(): { dark: boolean; toggle(): void }              // localStorage["punto-theme"]
useWorkGuard(work: { name: string; flush(): Promise<boolean> }):
  { leave(next: () => Promise<void>, failure: string): Promise<void> }
```

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("atrás cierra la hoja y se queda en la ruta", async () => {
  await user.click(screen.getByRole("button", { name: "Más" }));
  act(() => router.history.back());
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(router.state.location.pathname).toBe("/tejidos");
  expect(confirm).not.toHaveBeenCalled();
});
it("close(after) corre after cuando ya volvió, sin entrada sobrante", …)   // history.length no crece tras abrir y cerrar
it("cambiar de paso reemplaza la entrada", …)                             // atrás sale al origen, no al paso anterior
it("un paso apagado dice por qué", …)                                     // aria-disabled, muestra `disabled` al tocarlo, onStep sin llamar
it("si no se pudo guardar, pregunta", …)
// «No se pudo guardar «Gorro». Si sigues, perderás sus últimos cambios. ¿Continuar?»; al cancelar, next no corre
it("si next falla, avisa con failure", …)                                 // toast.error(failure)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/shell`. Expected: FAIL, los módulos no existen.
- [ ] **Step 3: Implementar los hooks.** `show` apila una entrada con `state.sheet = name`, misma ruta y búsqueda; `open` sale de ese estado; `close` hace `history.back()` y ejecuta `after` cuando el estado ya cambió. `useWorkGuard` reúne lo que hoy repiten las dos rutas: `switching`, `flush()` o `window.confirm`, y `useBlocker` que solo actúa si cambia el `pathname`, con `enableBeforeUnload: false`.
- [ ] **Step 4: Implementar `WorkShell`, `StepBar` y `Sheet`.** Barra: volver ("Volver al menú"), nombre, deshacer, ⋯ ("Más"); con `progress` muestra el porcentaje. `Sheet` usa `ui/sheet` desde abajo en celular y al lado en escritorio. `aside` es el panel lateral, solo en escritorio.
- [ ] **Step 5: Pasar las dos rutas al marco** con sus fases y pantallas de hoy, sin cambiar conducta. Borrar de las rutas el tema, la salida y el bloqueo repetidos.
- [ ] **Step 6: Verlas pasar.** Run: `bunx vitest run`. Expected: PASS, incluidas las pruebas de rutas sin editar sus aserciones.
- [ ] **Step 7: Commit** `Share one frame between both modes`.

## Entrega 2: Tejer

### Task 3: Qué se teje ahora, en ambos modos

**Files:**
- Create: `src/lib/crochet/knitting.ts`
- Test: `src/lib/crochet/knitting.test.ts`

**Interfaces:**
- Consumes: `buildLines`, `lineIndexAt`, `currentBlock`, `runs`, `lineDirection` (`reading.ts`); `currentStep`, `roundAtoms` (`fabric/steps.ts`); `localText`, `warningText` (`fabric/warnings.ts`); `lineKey` (`line-notes.ts`).
- Produces:
```ts
type KnittingToken = { kind: "text"; text: string } | { kind: "color"; hex: string; name: string; count: number };
type KnittingView = { label: string; instruction: KnittingToken[]; before?: string; after?: string;
  notice?: { kind: "note" | "warning"; text: string }; percent: number; finished: boolean };
knittingPercent(done: number, total: number): number
imageKnitting(project: Project): KnittingView            // project.pattern no nulo
fabricKnitting(fabric: Fabric, expanded: ExpandedRound[], warnings: Warning[][]): KnittingView
```

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("solo dice 100 al terminar", () => {
  expect(knittingPercent(999, 1000)).toBe(99);
  expect(knittingPercent(1000, 1000)).toBe(100);
  expect(knittingPercent(0, 0)).toBe(0);
});
it("imagen: una fila con dos colores", …)      // label "Fila 1 de 2"; tokens color {name, count} en el sentido de lectura
it("imagen: en modo grupo, solo el bloque actual", …)
it("tejido: label «Vuelta 2 de 11»", …)
it("tejido por vuelta: inicio y cierre van en before y after", …)
it("la nota gana al aviso", …)                 // con ambos, notice.kind === "note"
it("terminado: finished true, percent 100", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/lib/crochet/knitting.test.ts`. Expected: FAIL, el módulo no existe.
- [ ] **Step 3: Implementar.** El porcentaje cuenta puntos hechos y redondea hacia abajo en ambos modos. Etiquetas de imagen: Fila, Columna o Diagonal según la lectura. En tejidos, `before` son los átomos `start`/`climb` y `after` los `join`/`turn`, como hoy en `Knitter`.
- [ ] **Step 4: Verlas pasar.** Misma orden. Expected: PASS.
- [ ] **Step 5: Commit** `Describe the current step the same way in both modes`.

### Task 4: Caja de instrucción de alto fijo

**Files:**
- Create: `src/components/crochet/knitting/InstructionBox.tsx`
- Modify: `src/styles.css`
- Test: `src/components/crochet/knitting/InstructionBox.test.tsx`

**Interfaces:**
- Consumes: `KnittingView`.
- Produces: `InstructionBox({ view, onNotice }: { view: KnittingView; onNotice(): void })`; `fitText(fits: (px: number) => boolean): { px: number; scroll: boolean }`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
expect(fitText(() => true)).toEqual({ px: 25, scroll: false });
expect(fitText((px) => px <= 20)).toEqual({ px: 20, scroll: false });
expect(fitText(() => false)).toEqual({ px: 18, scroll: true });
```
```tsx
it("muestra muestra, nombre y número de cada color", …)        // «12 Rojo», muestra con aria-hidden
it("con scroll dice que hay más", …)                           // texto «Desliza para ver más»
it("la nota ocupa una línea y se toca", …)                     // botón que llama a onNotice
it("vuelve arriba al cambiar de paso", …)                      // scrollTop === 0
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/knitting/InstructionBox.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar.** La caja reserva siempre: etiqueta, línea previa, dos líneas de 25 px, línea posterior y línea de aviso, aunque estén vacías. Se mide en `useLayoutEffect` y otra vez con `ResizeObserver`, bajando de px en px.
- [ ] **Step 4: Verlas pasar.** Misma orden. Expected: PASS.
- [ ] **Step 5: Commit** `Keep the instruction box the same height`.

### Task 5: El dibujo sigue el paso actual

**Files:**
- Create: `src/components/crochet/useFollow.ts`
- Modify: `src/components/crochet/PatternCanvas.tsx`, `src/components/crochet/fabric/FabricCanvas.tsx`
- Test: `src/components/crochet/useFollow.test.tsx`

**Interfaces:**
- Produces: `useFollow(target: Box | null, key: string | number): { following: boolean; moved(): void; center(): void; view: Box | null }`, con `Box = { x: number; y: number; width: number; height: number }`. Ambos canvas ganan `follow?: boolean`; sin ella se comportan como hoy.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("sigue al avanzar", …)                    // cambia key y target → view === target nuevo
it("deja de seguir cuando la persona mueve el dibujo", …)  // moved() → following false; view no cambia
it("vuelve a seguir con el paso siguiente", …)             // cambia key → following true
it("vuelve a seguir con Centrar", …)                       // center() → following true
it("cambiar solo el tamaño de la caja no la descentra", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/useFollow.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar.** Cada canvas calcula la caja del paso (`active` en imagen, `step.positions` en tejidos), conserva la escala de la persona y solo mueve el centro; si la caja no cabe, reduce lo justo. El botón "Centrar" (44×44) aparece solo si `following` es falso.
- [ ] **Step 4: Verlas pasar.** Run: `bunx vitest run src/components/crochet`. Expected: PASS.
- [ ] **Step 5: Commit** `Follow the current stitch on the drawing`.

### Task 6: Una sola pantalla de Tejer

**Files:**
- Create: `src/components/crochet/knitting/{KnittingScreen,KnittingSheet}.tsx`
- Modify: `src/routes/index.tsx`, `src/routes/tejidos.tsx`, `scripts/phone-check.mjs`
- Delete: `src/components/crochet/Tracker.tsx`, `src/components/crochet/fabric/Knitter.tsx` y sus pruebas, después de trasladarlas
- Test: `src/components/crochet/knitting/KnittingScreen.test.tsx`

**Interfaces:**
- Consumes: Tareas 2 a 5; `useWakeLock`, `useStopwatch`, `moveProgress`, `moveStep`, `setMode`.
- Produces:
```ts
type KnittingSource =
  | { kind: "image"; project: Project; update(change: (p: Project) => Project): void }
  | { kind: "fabric"; fabric: Fabric; track(change: (f: Fabric) => Fabric): void };
KnittingScreen(props: { source: KnittingSource; name: string; status: SaveStatus; onBack(): void; onDesign(): void })
```

- [ ] **Step 1: Trasladar las pruebas de `Tracker` y `Knitter`** a `KnittingScreen.test.tsx`, una serie por modo, sin perder casos: origen, saltos, `trail`, notas, tiempo, avisos, modos y teclado.
- [ ] **Step 2: Agregar las pruebas nuevas que fallan**

```tsx
it("Anterior y Siguiente están siempre, y Siguiente cierra al terminar", …)  // apagado con finished
it("⋯ reúne todo lo que no es avanzar", …)
// Avanzar por · Tiempo · Ir a otra vuelta · Nota · Cambiar el diseño · Seguir tejiendo · Marcas · Hilo por color · Avisos · Reiniciar;
// Orden de lectura solo en imagen
it("Reiniciar pregunta antes", …)
it("Cambiar el diseño cierra la hoja y luego sale", …)       // onDesign tras close(after)
it("la flecha derecha avanza; el espacio sobre un botón no avanza dos veces", …)
it("tocar la nota abre la hoja en Nota", …)
```

- [ ] **Step 3: Verlas fallar.** Run: `bunx vitest run src/components/crochet/knitting`. Expected: FAIL, `KnittingScreen` no existe.
- [ ] **Step 4: Implementar.** Arriba: volver, nombre, porcentaje y ⋯, sin fila de pasos. Abajo: `InstructionBox` y dos botones de 72 px de alto, "Anterior" angosto y "Siguiente" ancho, fuera de cualquier desplazamiento. En escritorio, el contenido de `KnittingSheet` va en `aside`, no en una hoja.
- [ ] **Step 5: Pasar `/?phase=2` y `/tejidos?etapa=1` a `KnittingScreen`** y borrar los componentes viejos.
- [ ] **Step 6: Ampliar el medidor.** Quitar `pending` a los dos pasos de Tejer. Agregar `knit-image` y `knit-fabric`: `act` recorre el tejido entero con una vuelta de instrucción muy larga, una nota y un aviso, y falla si el `getBoundingClientRect()` de "Siguiente" cambia en algún paso.
- [ ] **Step 7: Verlas pasar.** Run: `bunx vitest run` y el medidor como en la Tarea 1. Expected: PASS; los pasos de Tejer sin problemas en las cuatro pantallas.
- [ ] **Step 8: Commit** `Knit from one screen in both modes`.

## Entrega 3: menú y guardados

### Task 7: Resúmenes con dibujo y avance

**Files:**
- Create: `src/lib/crochet/thumbnail.ts`
- Modify: `src/lib/crochet/storage.ts`, `src/lib/crochet/fabric/storage.ts`
- Test: `src/lib/crochet/storage.test.ts`, `src/lib/crochet/fabric/storage.test.ts`

**Interfaces:**
- Consumes: `imageKnitting`, `fabricKnitting`.
- Produces: `ProjectSummary` y `FabricSummary` ganan `percent?: number; started?: boolean; step?: string; thumb?: string`. `projectThumb(p: Project): string | undefined` y `fabricThumb(f: Fabric): string | undefined` (dataURL PNG, lado máximo 96 px). `rememberStep(id: string, step: string): Promise<void>` en cada almacén.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("guarda porcentaje y si empezó", …)              // avance a la mitad → percent 50, started true
it("avanzar no rehace el dibujo", …)                // projectThumb llamado una vez tras dos guardados con el mismo patrón
it("si no hay dibujo nuevo conserva el anterior", …)
it("rememberStep no cambia updated", …)
it("una biblioteca vieja, sin estos campos, se lee igual", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/lib/crochet/storage.test.ts src/lib/crochet/fabric/storage.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementar.** El dibujo se rehace solo si cambió la referencia de `pattern`/`palette` o de `rounds`/`color`. Si el canvas falla, devuelve `undefined` y el guardado sigue. `started` = hay algún punto tejido.
- [ ] **Step 4: Verlas pasar.** Misma orden. Expected: PASS.
- [ ] **Step 5: Commit** `Remember progress and a small drawing for each work`.

### Task 8: Lista única y "Seguir tejiendo"

**Files:**
- Create: `src/lib/crochet/works.ts`, `src/lib/crochet/routes.ts`
- Test: `src/lib/crochet/works.test.ts`, `src/lib/crochet/routes.test.ts`

**Interfaces:**
- Produces:
```ts
type Work = { mode: "image" | "fabric"; id: string; name: string; updated: number;
  percent?: number; started?: boolean; step?: string; thumb?: string };
listWorks(): Promise<{ works: Work[]; unreadable: ("image" | "fabric")[]; blocked: boolean }>
continueWork(works: Work[]): Work | null
// routes.ts
IMAGE_STEPS = ["foto", "medidas", "colores", "retoques", "tejer"]; type ImageStep
FABRIC_STEPS = ["inicio", "vueltas", "medida", "tejer"]; type FabricStep
imageStep(v: unknown): ImageStep          // inválido → "foto"
fabricStep(v: unknown): FabricStep        // inválido → "vueltas"
workLink(work: Work): { to: "/imagen"; search: { paso: ImageStep } } | { to: "/tejidos"; search: { paso: FabricStep } }
oldImageLink(phase: unknown): ImageStep | null    // 0 foto, 1 colores, 2 tejer
oldFabricLink(etapa: unknown): FabricStep | null  // 0 vueltas, 1 tejer
```

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("mezcla los dos modos, lo último primero", …)
it("con avance abre Tejer; sin avance, el último paso", () => {
  expect(workLink({ ...w, mode: "fabric", started: true, step: "medida" }).search.paso).toBe("tejer");
  expect(workLink({ ...w, mode: "fabric", started: false, step: "medida" }).search.paso).toBe("medida");
  expect(workLink({ ...w, mode: "image", started: false, step: "xx" }).search.paso).toBe("foto");
});
it("si un modo no se puede leer, muestra el otro", …)      // unreadable: ["fabric"], works con los de imagen
it("almacenamiento bloqueado: blocked true, sin lanzar", …)
it("sin guardados, continueWork es null", …)
it("oldImageLink", () => expect([0, 1, 2, 7, "x"].map(oldImageLink)).toEqual(["foto", "colores", "tejer", null, null]));
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/lib/crochet/works.test.ts src/lib/crochet/routes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementar** sobre `listProjects` y la biblioteca de tejidos. Los números de enlaces viejos se aceptan también como texto.
- [ ] **Step 4: Verlas pasar.** Misma orden. Expected: PASS.
- [ ] **Step 5: Commit** `List saved works from both modes together`.

### Task 9: Menú, nuevas direcciones y uso sin conexión

**Files:**
- Create: `src/components/crochet/menu/{MainMenu,SavedWorks}.tsx`, `src/routes/imagen.tsx`
- Modify: `src/routes/index.tsx`, `src/routes/tejidos.tsx`, `src/lib/offline/service-worker.js:8`, `src/lib/offline/render-service-worker.ts`, `scripts/phone-check.mjs`
- Delete: `WrongSection` y sus usos
- Test: `src/components/crochet/menu/MainMenu.test.tsx`, `src/test/{menu-route,index-route,tejidos-route,app-routing}.test.tsx`, `src/lib/offline/service-worker.test.ts`

**Interfaces:**
- Consumes: Tareas 7 y 8; `readImport`, `exportProject`, `downloadUnreadable`, `openProject`, `deleteProject`; de `fabric/storage.ts`, `openFabric`, `exportFabric`, `deleteFabric`, `downloadUnreadableFabrics`.
- Produces: rutas `/`, `/imagen?paso=`, `/tejidos?paso=&nuevo=`. `MainMenu()` y `SavedWorks({ works, onOpen, onChanged })`.

- [ ] **Step 1: Pasar las pruebas de `index-route` a `/imagen`** con su `paso`, y reemplazar las que ofrecían la otra sección por "importar abre el modo del archivo".
- [ ] **Step 2: Agregar las pruebas nuevas que fallan**

```tsx
it("sin nada guardado ofrece el ejemplo de los tulipanes", …)
it("Seguir tejiendo muestra nombre y porcentaje y abre lo último", …)
it("muestra las cuatro entradas con su texto", …)
// «Convierte una foto en patrón.» «Arma tu tejido vuelta a vuelta.» «Abrir o importar un tejido.»
it("Desde una imagen no borra lo guardado", …)            // el proyecto anterior sigue en la lista
it("reutiliza el proyecto activo si está vacío e intacto", …)
it("Punto por punto no crea nada hasta tocar Crear", …)   // la biblioteca no cambia al entrar y volver
it("Borrar pregunta; al cancelar sigue ahí", …)
it("guardado viejo sin dibujo muestra el genérico", …)
it("avisa si el almacenamiento está bloqueado o ilegible", …)
it.each([["/?phase=2", "/imagen", "tejer"], ["/?phase=9", "/", undefined], ["/tejidos?etapa=1", "/tejidos", "tejer"],
  ["/imagen?paso=nada", "/imagen", "foto"]])("%s lleva a una pantalla válida", …)
```
```ts
// service-worker.test.ts
expect(offlineFiles([], [])).toEqual(expect.arrayContaining(["/", "/imagen", "/tejidos", "/imagen?paso=tejer", "/tejidos?paso=tejer"]));
expect(offlineFiles([], []).some((f) => /phase=|etapa=/.test(f))).toBe(false);
it("sin conexión, /?phase=2 responde con la copia de /", …)
```

- [ ] **Step 3: Verlas fallar.** Run: `bunx vitest run src/test src/components/crochet/menu src/lib/offline`. Expected: FAIL, falta `/imagen`.
- [ ] **Step 4: Implementar las rutas.** `validateSearch` usa `imageStep`/`fabricStep`; los enlaces viejos redirigen en `beforeLoad` con `replace`. Hasta la Entrega 5, `foto` y `medidas` muestran la pantalla actual de Diseñar y `colores` y `retoques` la de Compilar. Hasta la Entrega 4, los tres primeros pasos de tejidos muestran `Designer`; con `nuevo=true` se ve su formulario de creación. Cada cambio de paso llama a `rememberStep`.
- [ ] **Step 5: Implementar menú y guardados** según el boceto. `SavedWorks` es una hoja: dibujo, nombre, tipo, porcentaje, abrir, exportar y borrar; "Importar" arriba. Abrir uno lo activa (`openProject` u `openFabric`) y navega con `workLink`. Volver al menú desde un modo guarda primero con `leave`.
- [ ] **Step 6: Actualizar el modo sin conexión.** `PAGES` gana `"/imagen"`; `offlineFiles()` cambia las direcciones viejas por los pasos nuevos, porque una redirección guardada falla al navegar.
- [ ] **Step 7: Ampliar el medidor** con `menu`, `menu-empty` y `saved` (doce guardados), sin `pending`, y pasar los demás a las direcciones nuevas.
- [ ] **Step 8: Verlas pasar.** Run: `bunx vitest run`, `bun run build` y el medidor. Expected: PASS y los tres pasos del menú sin problemas.
- [ ] **Step 9: Commit** `Start from a menu and gather saved works`.

## Entrega 4: punto por punto

### Task 10: Separar la edición de vueltas de su pantalla

**Files:**
- Create: `src/components/crochet/fabric/useRoundEditor.ts`
- Modify: `src/components/crochet/fabric/Designer.tsx`
- Test: `src/components/crochet/fabric/useRoundEditor.test.tsx`; `Designer.test.tsx` pasa sin tocar sus aserciones

**Interfaces:**
- Consumes: `edit.ts`, `expand`, `fabricWarnings`, `suggestRepeats`.
- Produces:
```ts
type Scope = "round" | "repeat" | "one";
useRoundEditor(args: { fabric: Fabric; design(change: (f: Fabric) => Fabric): void; undo(): void }): {
  expanded: ExpandedRound[]; warnings: Warning[][]; index: number; round: Round; position: number | null;
  selection: Selection; scope: Scope; setScope(s: Scope): void; choose(index: number, position?: number): void;
  notice: { text: string; undo?: () => void } | null; restorable: boolean;
  setStitch(stitch: StitchId): void; restore(): void; setMotif(motif: StitchId[]): void; setRepeats(n: number): void;
  flatten(): void; adjust(): void; addRound(): void; duplicateRound(): void; deleteRound(): void }
```
`Selection` sale de `FabricCanvas.tsx`; `StitchId` y `Round`, de `src/lib/crochet/fabric/types.ts`; `Scope`, de `Designer.tsx`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("cada alcance cambia lo suyo", …)              // round: todas; repeat: la misma posición en cada repetición; one: uno
it("borrar la vuelta elegida elige la anterior", …)
it("una edición que retrocede el avance avisa y se deshace", …)  // notice.undo() devuelve fabric.progress al valor previo
it("una edición rechazada explica la razón y no cambia nada", …) // notice.text === reason
it("el alcance «solo uno» no pasa a otra vuelta", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/fabric/useRoundEditor.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Mover, no reescribir.** Estado, derivados, `choose`, `rewound`, `apply`, `insert` y `adjust` salen de `Designer.tsx`, que queda con pantalla y atajos.
- [ ] **Step 4: Verlas pasar.** Run: `bunx vitest run src/components/crochet/fabric`. Expected: PASS.
- [ ] **Step 5: Commit** `Split round editing from its screen`.

### Task 11: Inicio y Vueltas

**Files:**
- Create: `src/components/crochet/fabric/{StartStep,RoundsStep,RoundList}.tsx`
- Modify: `src/routes/tejidos.tsx`, `src/styles.css`, `scripts/phone-check.mjs`
- Test: `src/components/crochet/fabric/{StartStep,RoundsStep}.test.tsx`, `src/test/tejidos-route.test.tsx`

**Interfaces:**
- Consumes: `useRoundEditor`, `WorkShell`, `useSheet`, `newFabric`.
- Produces: `StartStep({ fabric, onCreate }: { fabric: Fabric | null; onCreate(f: Fabric): void })`; `RoundsStep({ editor, fabric, follow? })`; `RoundList({ editor, onClose })`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("Inicio: elige forma, punto y tamaño, y Crear entrega el tejido", …)
it("Inicio en un tejido empezado muestra cómo empezó y ofrece crear otro", …)  // sin campos editables
it("sin tejido, Vueltas, Color y medida y Tejer están apagados: «Primero crea tu tejido.»", …)
it("‹ › cambian de vuelta y se apagan en los extremos", …)       // «Vuelta 6 de 11»
it("dice «Se ondula: sobra 14 %» y Dejar plana lo resuelve", …)
it("las tres pestañas reúnen sus controles", …)
// Punto: puntos, «En: toda la vuelta», Dejar plana · Motivo: agregar, mover, quitar · Repeticiones: −, número, +, Dejar plana
it("tocar «Vuelta 6 de 11» abre la lista", …)                    // Agregar, Duplicar, Eliminar, «Ajustar desde aquí hacia afuera»
it("una edición que retrocede el avance avisa con Deshacer, sin preguntar", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/fabric src/test/tejidos-route.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** según el boceto. Los controles de Vueltas miden lo mismo en las tres pestañas (unos 262 px); la fila de puntos y el motivo se deslizan a lo ancho en su caja. El aviso ocupa una línea reservada. El número de repeticiones usa `inputMode="numeric"`.
- [ ] **Step 4: Conectar la ruta.** Crear guarda, activa el tejido, quita `nuevo` y pasa a `vueltas` con `replace`. Sin tejido abierto, cualquier paso cae en `inicio`.
- [ ] **Step 5: Ampliar el medidor** con `fabric-start`, `fabric-rounds` (una vez por pestaña) y `fabric-round-list` con 60 vueltas.
- [ ] **Step 6: Verlas pasar.** Run: `bunx vitest run` y el medidor. Expected: PASS y sin problemas.
- [ ] **Step 7: Commit** `Edit rounds comfortably on a phone`.

### Task 12: Color y medida, y escritorio de punto por punto

**Files:**
- Create: `src/components/crochet/fabric/MeasureStep.tsx`
- Modify: `src/routes/tejidos.tsx`, `src/styles.css`, `scripts/phone-check.mjs`
- Delete: `src/components/crochet/fabric/Designer.tsx`, tras trasladar sus pruebas a `RoundsStep.test.tsx`
- Test: `src/components/crochet/fabric/MeasureStep.test.tsx`, `RoundsStep.test.tsx`

**Interfaces:**
- Consumes: `finishedSize(f, e)`, `useRoundEditor`.
- Produces: `MeasureStep({ fabric, expanded, design })`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("cambia color, ancho y alto del punto y actualiza la medida final", …)
it("un ancho inválido no se guarda y conserva el anterior", …)
it("deshacer funciona en Inicio, Vueltas y Color y medida", …)
it("en escritorio las tres pestañas y la lista se ven a la vez", …)   // usePhone → false
it("2.000 puntos: cambiar uno tarda menos de 300 ms", …)              // caso trasladado de Designer.test.tsx
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/fabric`. Expected: FAIL.
- [ ] **Step 3: Implementar.** En escritorio, `aside` muestra lista de vueltas, punto, motivo y repeticiones sin pestañas. Los atajos Ctrl+Z y Ctrl+Y se conservan. ⋯ ofrece lo que hoy exporta este modo, tema y ayuda.
- [ ] **Step 4: Ampliar el medidor** con `fabric-measure`. Run: `bunx vitest run` y el medidor. Expected: PASS y sin problemas.
- [ ] **Step 5: Commit** `Finish the stitch-by-stitch journey`.

## Entrega 5: desde una imagen

### Task 13: Saber si el patrón está al día

**Files:**
- Create: `src/lib/crochet/recalculation.ts`
- Modify: `src/lib/crochet/{types,project-schema,compilation-result,storage,import-file}.ts`
- Test: `src/lib/crochet/{recalculation,project-schema,storage,import-file}.test.ts`

**Interfaces:**
- Produces:
```ts
type InputPart = "size" | "stitch" | "colors" | "photo" | "adjustments";
// Pattern gana: madeWith?: Record<InputPart, string>; paletteEdited?: boolean
inputMarks(project: Project): Record<InputPart, string>     // hash corto y estable; la paleta no entra
adoptPattern(project: Project): Project
recalculation(project: Project): { state: "current" | "auto" | "ask"; changed: InputPart[] }
changedText(changed: InputPart[]): string
```
`applyCompilation` escribe `madeWith` y quita `paletteEdited`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("un proyecto viejo, sin madeWith, no se recalcula solo", () => {
  const old = adoptPattern(projectFromVersionOne);          // patrón sin madeWith ni madeFor
  expect(recalculation(old).state).toBe("current");
  expect(recalculation({ ...old, compile: { ...old.compile, colors: 5 } }).state).toBe("ask");
});
it("un proyecto viejo cuya medida ya no coincide pregunta", …)   // madeFor distinto → "ask", changed ["size"]
it("adoptPattern dos veces da lo mismo", …)
it("sin nada protegido se recalcula solo", …)                    // "auto"
it.each(["edited", "paletteEdited", "nota", "avance"])("con %s pregunta", …)
it("sin foto visible nunca recalcula", …)                        // "current"
it("cambiar un color de la paleta no cuenta como entrada", …)
it("mover la foto cuenta como photo; el brillo, como adjustments", …)
it("changedText", () => expect(changedText(["colors"])).toBe("Cambiaste el número de colores. El patrón sigue como estaba"));
it("el esquema conserva madeWith y paletteEdited al exportar e importar", …)
it("loadProject, openProject y readImport devuelven el proyecto ya adoptado", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/lib/crochet`. Expected: FAIL.
- [ ] **Step 3: Implementar.** `adoptPattern` llena `madeWith` con las entradas actuales, salvo medidas y puntada, que salen de `madeFor`; y marca `paletteEdited: true`, porque no se puede saber qué se tocó. Corre en `loadProject`, `openProject` (`storage.ts`) y `readImport` (`import-file.ts`), sin cambiar `updated`. Partes: `size` columnas y filas; `stitch` puntada y muestra; `colors` cantidad, fondo, automático o fijo; `photo` capas visibles; `adjustments` el resto. Con varias partes, el texto las une con comas e «y»: «el tamaño», «la puntada», «el número de colores», «la foto», «los ajustes».
- [ ] **Step 4: Verlas pasar.** Misma orden. Expected: PASS.
- [ ] **Step 5: Commit** `Know when a pattern no longer matches its photo`.

### Task 14: Recalcular solo, sin pisar nada

**Files:**
- Create: `src/components/crochet/image/{useAutoCompile.ts,UpdateNotice.tsx}`
- Test: `src/components/crochet/image/{useAutoCompile,UpdateNotice}.test.tsx`

**Interfaces:**
- Consumes: `recalculation`, `changedText`, `compilationLoss`, `applyCompilation`, `rasterize`, `compile.worker.ts` con su mensaje `{ id, req }`.
- Produces: `useAutoCompile({ project, update, active, onReplaced }): { state: "idle" | "working" | "error" | "ask"; changed: InputPart[]; loss: string | null; run(): void }`; `UpdateNotice({ compile })`. `onReplaced()` avisa que el patrón es otro. Esta tarea no toca ninguna pantalla; la Tarea 16 lo conecta.

- [ ] **Step 1: Escribir las pruebas que fallan**, con un worker simulado y reloj falso

```ts
it("gana la petición más nueva aunque la vieja responda después", async () => {
  change({ colors: 4 }); tick(300); change({ colors: 6 }); tick(300);
  worker.reply(2, six); worker.reply(1, four);
  expect(current().pattern!.cells).toEqual(six.pattern.cells);
});
it("en Colores espera 300 ms tras el último ajuste", …)
it("al entrar en Retoques o Tejer calcula solo si algo cambió", …)
it("con retoques no calcula hasta run()", …)
it("si falla, conserva el patrón y run() reintenta", …)
it("un retoque hecho mientras calcula no se pierde", …)      // la respuesta se descarta y pasa a "ask"
it("cambiar el número de colores saca paleta nueva esa vez", …)  // req.opts.autoPalette true; el proyecto conserva su valor
it("el aviso dice qué se pierde y pide confirmar", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/image`. Expected: FAIL.
- [ ] **Step 3: Implementar.** Cada petición guarda `inputMarks` y la referencia del patrón de cuando salió; la respuesta solo entra si es la última y ambos siguen iguales. "Calculando…" se muestra sobre el dibujo sin mover controles. Textos: "Actualizar", "Reintentar".
- [ ] **Step 4: Verlas pasar.** Misma orden. Expected: PASS.
- [ ] **Step 5: Commit** `Recalculate the pattern without losing manual work`.

### Task 15: Foto

**Files:**
- Create: `src/components/crochet/image/PhotoStep.tsx`, `src/components/crochet/image/gestures.ts`
- Modify: `src/routes/imagen.tsx`, `scripts/phone-check.mjs`
- Test: `src/components/crochet/image/{PhotoStep,gestures}.test.tsx`

**Interfaces:**
- Produces: `PhotoStep({ project, update })`; `useGestures(handlers: { onDrag?(dx, dy, at: Point): void; onDragEnd?(): void; onCancel?(): void; onPinch(scale: number, at: Point, dx: number, dy: number): void; onTap?(at: Point): void })`, que devuelve los manejadores de puntero. `Point = { x: number; y: number }`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("dos dedos que se separan al doble dan escala 2", …)
it("al llegar el segundo dedo cancela el arrastre", …)        // onCancel una vez, sin onDragEnd
it("soltar un dedo no hace saltar la foto", …)
```
```tsx
it("Elegir foto y Usar la cámara", …)                         // accept image/*; capture="environment" solo en la cámara
it("Encuadre: girar, voltear, rellenar y recortar por los bordes", …)
it("Capas: elegir, ordenar, ocultar, opacidad y borrar", …)
it("Ajuste fino conserva todos los deslizadores de hoy, incluidos los cuatro del recorte", …)
it("cada control ofrece Restablecer", …)
it("sin foto visible ni patrón, los demás pasos se apagan: «Primero elige una foto.»", …)
it("con patrón y sin foto, Colores, Retoques y Tejer siguen abiertos", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/image`. Expected: FAIL.
- [ ] **Step 3: Implementar.** Foto a pantalla completa con pestañas Encuadre, Capas y Ajuste fino. Los bordes del recorte tienen zonas de toque de 44 px. Una foto que no se puede abrir avisa y deja las demás como estaban.
- [ ] **Step 4: Ampliar el medidor** con `photo-empty` y `photo` (una vez por pestaña). Run: `bunx vitest run` y el medidor. Expected: PASS y sin problemas.
- [ ] **Step 5: Commit** `Frame photos with your fingers`.

### Task 16: Tamaño y puntada, y Colores

**Files:**
- Create: `src/components/crochet/image/{SizeStep,ColorsStep,ColorSheet}.tsx`
- Modify: `src/routes/imagen.tsx`, `scripts/phone-check.mjs`
- Test: `src/components/crochet/image/{SizeStep,ColorsStep}.test.tsx`, `src/test/imagen-route.test.tsx`

**Interfaces:**
- Consumes: `useAutoCompile`, `UpdateNotice`, `physicalDimensions`, `removeFromPalette`.
- Produces: `SizeStep({ project, update })`; `ColorsStep({ project, update, compile })`; `ColorSheet({ project, index, update, onClose })`. Todo cambio de paleta pone `pattern.paletteEdited = true`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("Tamaño muestra la medida final y no pasa de 10.000 puntos", …)
it("Puntada: tipo y muestra de 10 cm; Lectura: sentido y esquina", …)
it("Colores: Cantidad, Paleta, Imagen y Avanzado reúnen los controles de hoy", …)
it("cambiar, renombrar, agregar, fusionar o borrar un color protege la paleta", …)  // paletteEdited true
it("cambiar un color no recalcula", …)                                              // el worker no recibe nada
it("con retoques aparece el aviso y se puede ir a Tejer sin actualizar", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/image`. Expected: FAIL.
- [ ] **Step 3: Implementar.** Pestañas de alto fijo; la paleta se desplaza en su caja; tocar un color abre `ColorSheet`. El dibujo del patrón queda visible mientras se mueve un ajuste.
- [ ] **Step 4: Conectar el cálculo.** `imagen.tsx` crea un solo `useAutoCompile`, con `active` en Colores, Retoques y Tejer, y muestra ahí `UpdateNotice` en lugar de `OutdatedNotice`. Hasta la Tarea 17, Retoques sigue mostrando `Compiler`. En `src/test/imagen-route.test.tsx`: `it("entrar en Tejer tras cambiar el tamaño calcula una vez", …)`.
- [ ] **Step 5: Ampliar el medidor** con `size` y `colors` (una vez por pestaña, con 32 colores) y `color-sheet`. Run: `bunx vitest run` y el medidor. Expected: PASS y sin problemas.
- [ ] **Step 6: Commit** `Choose size and colors while seeing the pattern`.

### Task 17: Retoques con los dedos

**Files:**
- Create: `src/components/crochet/image/{useRetouch.ts,RetouchStep.tsx}`
- Modify: `src/components/crochet/PatternCanvas.tsx`, `src/routes/imagen.tsx`, `scripts/phone-check.mjs`
- Test: `src/components/crochet/image/{useRetouch,RetouchStep}.test.tsx`

**Interfaces:**
- Consumes: `useGestures`, `floodFill`, `cleanStrays`, `useAutoCompile.onReplaced`.
- Produces: `useRetouch({ project, update }): { begin(): void; paint(cell: number, color: number): void; commit(): void; cancel(): void; record(change: (p: Project) => Project): void; undo(): void; redo(): void; canUndo: boolean; canRedo: boolean; clear(): void }`, creado en la ruta. `RetouchStep({ project, retouch })`. `ColorSheet` y `ColorsStep` cambian la paleta con `record`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("el segundo dedo cancela el trazo y mueve la vista", () => {
  down(1, cellA); move(1, cellB); down(2, cellC); move(2, cellD); up(1); up(2);
  expect(current().pattern!.cells).toEqual(before);
  expect(retouch().canUndo).toBe(false);
});
it("un trazo entero es un solo deshacer", …)
it("un trazo rápido no deja huecos", …)                       // puntos entre dos eventos también pintados
it("deshacer devuelve celdas, paleta y las marcas edited y paletteEdited", …)
it("guarda 60 pasos", …)
it("sobrevive al cambio de paso y se vacía al recalcular", …)
it("Mover, Pincel, Borrador, Bote y Cuentagotas; Limpiar puntos sueltos aparte", …)
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/components/crochet/image`. Expected: FAIL.
- [ ] **Step 3: Implementar.** El trazo en curso vive aparte del proyecto y entra con `commit`. Los atajos de teclado de hoy se conservan. La barra muestra Deshacer solo en este paso; en los demás de imagen, no.
- [ ] **Step 4: Ampliar el medidor** con `retouch`. Run: `bunx vitest run` y el medidor. Expected: PASS y sin problemas.
- [ ] **Step 5: Commit** `Retouch with one finger and move with two`.

### Task 18: Escritorio, limpieza y comprobación final

**Files:**
- Modify: `src/routes/imagen.tsx`, `src/styles.css`, `scripts/phone-check.mjs`
- Delete: `Compiler.tsx`, `Composer.tsx`, `SetupPanel.tsx`, `OutdatedNotice.tsx`, `Welcome.tsx` y `ProjectsDialog.tsx` de `src/components/crochet/`, y sus reglas CSS, tras trasladar las pruebas que sigan vigentes
- Create: `.superpowers/sdd/2026-12-28-movil-primero/prueba-en-celulares.md`
- Test: `src/test/imagen-route.test.tsx`

**Interfaces:**
- Consumes: todo lo anterior. Produces: nada nuevo.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("en escritorio, Colores y Retoques muestran paleta e hilo por color", …)
it("en escritorio ningún control queda tras una pestaña", …)
it("⋯ ofrece nombre, exportar, PDF, PNG, tema y ayuda", …)
it("un archivo exportado con la versión anterior abre con avance, notas y tiempo", …)  // un caso por modo
```

- [ ] **Step 2: Verlas fallar.** Run: `bunx vitest run src/test/imagen-route.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar el panel de escritorio** con `PalettePanel` y `YarnPanel`, que se conservan (sus cambios de paleta pasan por `record`), y borrar pantallas y CSS sin uso. Confirmar con `git grep` cada clase y archivo antes de borrarlo.
- [ ] **Step 4: Dejar el medidor sin ningún `pending`** y agregar texto agrandado al 200 %: "Siguiente" sigue visible y nada desplaza la página.
- [ ] **Step 5: Comprobar todo.** Run: `bunx vitest run && bunx tsc --noEmit && bun run build`, el medidor, y una pasada a mano en Chrome de los dos recorridos completos, también sin conexión. Expected: todo sin errores; 2.000 puntos por debajo de 300 ms.
- [ ] **Step 6: Escribir la lista para celulares reales:** en Android y en iPhone, pellizcar, pintar, cámara, teclado, instalar, sin conexión y botón o gesto de atrás. La llena Johnny; hasta entonces el trabajo **no** se da por terminado, y así se informa.
- [ ] **Step 7: Commit** `Finish the phone-first journey`.
