# Detalles de «móvil primero» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corregir los doce detalles que quedaron anotados al unir «móvil primero» a `main`.

**Architecture:** Arreglos pequeños sobre componentes existentes, sin pantallas ni dependencias nuevas. Cada tarea agrupa los detalles que comparten archivos.

**Tech Stack:** TypeScript, React 19, TanStack Router, canvas 2D, Tailwind v4, Vitest 4, Bun.

**Spec:** `docs/superpowers/specs/2026-12-28-movil-primero-design.md`

## Global Constraints

- Celular = `(max-width: 899px), (max-height: 499px)`. La página nunca se desplaza; las listas largas se desplazan dentro de su caja.
- Todo cabe en 360×640 y 360×560: se achica el dibujo, nunca los botones.
- En celular, todo lo tocable mide al menos 44×44 px sin superponerse; texto de 14 px o más; campos de 16 px.
- Textos de la interfaz en español, de tú. Commits en inglés.
- Mecánica en `src/lib/crochet`; canvas y controles en `src/components/crochet`; colores de interfaz solo con los tokens de `src/styles.css`.
- Los proyectos guardados y exportados de hoy abren con su avance, notas y tiempo; todo campo nuevo es opcional.
- Todo ocurre en el cliente. No editar `src/routeTree.gen.ts`, `supabase/migrations/` ni `drizzle/`. Sin dependencias nuevas.

## Review Focus

- Cambiar el tema con el cronómetro en marcha y el dibujo acercado: siguen el tiempo, la vuelta y el acercamiento, y el dibujo toma los colores nuevos (Tarea 1).
- Actualizar un tejido empezado cuando a la vez se pierde avance y cambia la lectura: un solo aviso con las dos cosas (Tarea 1).
- Una capa vieja guardada fuera de la cuadrícula: cambiar opacidad o voltear no la mueve (Tarea 2).
- Falla el primer cálculo, sin patrón previo: el mensaje no dice que se conservó algo (Tarea 3).
- La exportación falla: el botón vuelve a servir (Tarea 3).

## Fuera de este plan

Los menores que solo están en el registro anterior (gestos cancelados, proporciones `madeFor` en Tejer, zoom al cambiar tamaño, copia cuadrática en Retoques, tope de celdas de filet y mosaico).

---

### Task 1: Tejer sin interrupciones

**Files:**
- Modify: `src/routes/imagen.tsx`, `src/routes/tejidos.tsx`, `src/components/crochet/image/useAutoCompile.ts`, `src/lib/crochet/recalculation.ts`; el componente que dibuja cada canvas de Tejer, si no repinta al cambiar el tema
- Test: `src/test/imagen-route.test.tsx`, `src/test/tejidos-route.test.tsx`, la prueba existente de `recalculation` y la de `useAutoCompile`

**Interfaces:**
- Consumes: `settingsAfterCompile(project)`, `compilationLoss`, `lossOf(project)`.
- Produces: `readingChange(project: Project): string | null` en `recalculation.ts` (usa el tipo de proyecto que ya reciben sus vecinas).

- [ ] **Step 1: Pruebas que fallan**
  - En las dos rutas: con `KnittingScreen` abierto y el cronómetro en marcha, cambiar el tema no lo desmonta y el cronómetro sigue en marcha.
  - Tras cambiar el tema, el canvas del dibujo se vuelve a pintar con el valor nuevo de los tokens.
  - `readingChange` devuelve `"Cambiará el orden en que lees las vueltas."` cuando hay avance y `settingsAfterCompile(project).reading` tiene valores distintos de `project.settings.reading`; `null` sin avance o si son iguales (comparar valores, no referencias).
  - El aviso de actualizar junta en un solo texto la pérdida de avance, los hilos y la lectura, cuando corresponden.
  - En `/tejidos`, con un tejido abierto, al crear otro la cabecera no muestra el nombre del anterior: muestra `"Tejido nuevo"`.
- [ ] **Step 2: Correrlas y ver que fallan** por la razón esperada.
- [ ] **Step 3: Implementar.** La clave de `KnittingScreen` queda en `id` en ambas rutas. Los canvas repintan porque el tema entra en las dependencias de su efecto de pintura, sin volver a montar ni perder el acercamiento. `lossOf` suma `readingChange`.
- [ ] **Step 4: Pruebas enfocadas y después todo** (`bunx vitest run`, `bunx tsc --noEmit`, `git diff --check`).
- [ ] **Step 5: Commit** `Keep knitting through theme changes and announce reading changes`

### Task 2: Capas e importación

**Files:**
- Modify: `src/components/crochet/image/PhotoStep.tsx`, `src/components/crochet/image/SizeStep.tsx`, `src/lib/crochet/layers.ts`, `src/routes/imagen.tsx`, `src/components/crochet/menu/open-work.ts`
- Test: las pruebas existentes de `layers`, `PhotoStep`, `SizeStep`, `open-work` e `imagen-route`

**Interfaces:**
- Consumes: `keepLayerInside(layer, world)`, `storeImport(found: Imported): Promise<WorkLink>`.
- Produces: nada que use otra tarea.

- [ ] **Step 1: Pruebas que fallan**
  - Con una capa guardada fuera de la cuadrícula, cambiar su opacidad o voltearla conserva su posición y su escala exactas. Moverla, escalarla o girarla sí la acomoda.
  - Al cambiar en Tamaño el ancho o el alto de la cuadrícula, cada capa queda como la devuelve `keepLayerInside` con las medidas nuevas.
  - Importar desde `/imagen` un proyecto con patrón y avance abre en Tejer, igual que desde el menú; uno sin avance abre en el mismo paso que daría el menú.
  - «Eliminar capa» llama a `window.confirm("¿Eliminar esta capa? No se puede deshacer.")`; si se cancela, la capa sigue; si se acepta, se borra.
- [ ] **Step 2: Correrlas y ver que fallan.** Si importar desde `/imagen` ya abriera en Tejer, dejar la prueba y anotarlo en el informe.
- [ ] **Step 3: Implementar.** La regla de a qué paso abrir vive en un solo lugar, usado por el menú y por `/imagen`.
- [ ] **Step 4: Pruebas enfocadas y después todo.**
- [ ] **Step 5: Commit** `Leave layers where they are and open imports where they were left`

### Task 3: Avisos, menú y exportación

**Files:**
- Modify: `src/components/crochet/image/UpdateNotice.tsx`, `src/components/crochet/menu/SavedWorks.tsx`, `src/components/crochet/menu/MainMenu.tsx`, `src/components/crochet/ExportButton.tsx`, `src/components/ui/dialog.tsx`, `src/components/ui/sheet.tsx`
- Test: `UpdateNotice.test.tsx`, la prueba de `ExportButton`, la de `MainMenu`, `LessonCard.test.tsx`, `src/test/tejidos-route.test.tsx`

**Interfaces:**
- Consumes: nada de otras tareas.
- Produces: nada que use otra tarea.

- [ ] **Step 1: Pruebas que fallan**
  - El aviso «ask» usa `role="status"` y no lleva `border-destructive`; el de error conserva `role="alert"` y `border-destructive`.
  - Si falla el cálculo sin patrón previo, el texto es `"No se pudo calcular el patrón."`; con patrón previo sigue siendo `"No se pudo calcular el patrón. Se conservó lo que tenías."`.
  - Un archivo inválido en Mis guardados muestra `"El archivo no es un trabajo válido."`.
  - Con `saved.blocked`, tocar el ejemplo no navega a una Foto vacía: se queda en el menú y muestra con `role="alert"` `"Tu navegador no deja guardar, así que el ejemplo no se puede abrir."`.
  - Dos toques seguidos en exportar crean y descargan una sola vez; el botón está deshabilitado mientras tanto y vuelve a servir al terminar o al fallar.
  - El botón de cerrar de diálogos y hojas se llama `"Cerrar"`; no queda ningún `"Close"` visible ni para lectores de pantalla.
- [ ] **Step 2: Correrlas y ver que fallan.**
- [ ] **Step 3: Implementar.** El bloqueo del doble toque usa una referencia, porque el estado de React llega tarde para dos toques en el mismo cuadro.
- [ ] **Step 4: Pruebas enfocadas y después todo.**
- [ ] **Step 5: Commit** `Calm the update notice and stop double exports`

### Task 4: Letra legible en escritorio

**Files:**
- Modify: `src/styles.css`
- Test: `src/test/styles.test.ts` o donde esté hoy `styles.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: nada que use otra tarea.

- [ ] **Step 1: Prueba que falla:** ningún `font-size` de `src/styles.css` queda por debajo de 12 px (contar `px` y `rem`, con 1rem = 16 px). Las reglas de celular siguen en 14 px o más.
- [ ] **Step 2: Correrla y ver que falla** nombrando las reglas de 8 a 10 px.
- [ ] **Step 3: Implementar.** Subir esas reglas a 12 px, dando sitio donde el texto se corte, y borrar las reglas de 700 px que ya nada usa (comprobar cada clase con `git grep`).
- [ ] **Step 4: Mirar el resultado** a 1280×800 y 900×700 en Colores y Tejer, claro y oscuro, con capturas en el scratchpad: sin texto cortado ni superpuesto.
- [ ] **Step 5: Todas las pruebas y commit** `Raise the smallest desktop text to 12px`

### Task 5: Medidor completo y restos de código

**Files:**
- Modify: `scripts/phone-check.mjs`, `scripts/phone-check.test.mjs`, `src/lib/crochet/compilation-result.ts` y su prueba, `src/components/crochet/image/SizeStep.tsx`; lo que el medidor descubra que no cumple

**Interfaces:**
- Consumes: el estado de la interfaz después de las tareas 1 a 4.
- Produces: el medidor que se corre en la revisión final.

- [ ] **Step 1: Ampliar el medidor.** Abre y mide la ayuda y la hoja ⋯ de Diseño en cada tamaño donde existen. Al 200 % mide todos los controles, también los que hay que alcanzar desplazando su caja; si uno no se puede medir, falla nombrándolo en vez de saltarlo.
- [ ] **Step 2: Correrlo** contra `NITRO_PRESET=node-server bun run build` servido en el puerto 4921, y guardar la salida en el informe.
- [ ] **Step 3: Corregir** en la interfaz lo que falle, sin aflojar los límites. Si algo exigiera rediseñar una pantalla, no hacerlo: informar DONE_WITH_CONCERNS con la medida.
- [ ] **Step 4: Borrar restos.** Quitar `compilationInputs` y `outdatedPattern` con sus pruebas, tras confirmar con `git grep` que nada más los usa. `SizeStep.tsx` importa el tope de puntos de `src/lib/crochet/fabric/limits.ts` en vez de repetir `MAX_STITCHES`.
- [ ] **Step 5: Todas las pruebas, medidor sin fallos y commit** `Measure help and design sheets and drop unused code`
