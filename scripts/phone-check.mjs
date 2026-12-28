// Measures the running app on phone screens in a real Chrome.
// Usage: node scripts/phone-check.mjs --url URL [--step name] [--shots folder]
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

export const SCREENS = [
  [360, 560],
  [360, 640],
  [390, 844],
  [844, 390],
];

/**
 * What to measure. `seed` names a file in scripts/phone-seeds that is imported first, `act` is
 * JavaScript run in the page before measuring (throwing is a problem) and `pending` reports
 * without failing.
 *
 * @type {{ name: string, path: string, seed?: string, act?: string, pending?: boolean }[]}
 */
export const STEPS = [
  { name: "home", path: "/", pending: true },
  { name: "image-compile", path: "/?phase=1", pending: true },
  { name: "image-knit", path: "/?phase=2", pending: true },
  { name: "fabric", path: "/tejidos", pending: true },
  { name: "fabric-knit", path: "/tejidos?etapa=1", pending: true },
];

const CHROME = "/usr/bin/google-chrome";
const SEEDS = path.join(path.dirname(fileURLToPath(import.meta.url)), "phone-seeds");
const PARALLEL = 8;
const TIMEOUT = 15_000;

/** What is wrong with one measured screen, in words. */
export function problems(report) {
  const found = [];
  const { width, height, scrollWidth, scrollHeight } = report.page;
  if (scrollHeight > height)
    found.push(`La página se desplaza: ${scrollHeight} de ${height} px de alto`);
  if (scrollWidth > width)
    found.push(`La página se desplaza: ${scrollWidth} de ${width} px de ancho`);
  for (const t of report.targets)
    if (t.width < 44 || t.height < 44) found.push(`«${t.name}» mide ${t.width}×${t.height}`);
  report.targets.forEach((a, i) => {
    for (const b of report.targets.slice(i + 1))
      if (overlap(a.shown ?? a, b.shown ?? b))
        found.push(`«${a.name}» y «${b.name}» se superponen`);
  });
  for (const t of report.texts)
    if (t.size < 14) found.push(`«${t.name}» tiene texto de ${t.size} px`);
  for (const f of report.fields)
    if (f.size < 16) found.push(`El campo «${f.name}» tiene texto de ${f.size} px`);
  return found;
}

function overlap(a, b) {
  return (
    Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) &&
    Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y)
  );
}

/** Runs inside the page: it is sent as source, so it cannot use anything from this file. */
function collect() {
  const round = (n) => Math.round(n * 10) / 10;
  const label = (el) =>
    (
      el.getAttribute("aria-label") ||
      el.labels?.[0]?.textContent ||
      el.textContent ||
      el.title ||
      el.placeholder ||
      el.tagName.toLowerCase()
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);
  const visible = (el) => {
    if (!el.checkVisibility({ visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    // 1×1 is the screen-reader-only pattern.
    return r.width > 1 && r.height > 1;
  };
  // The part of a box that the scrolling boxes around it let through; null if none of it.
  const through = (el, box) => {
    let { left, top, right, bottom } = box;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (p === document.documentElement) break;
      const style = getComputedStyle(p);
      const clip = p.getBoundingClientRect();
      if (/auto|scroll/.test(style.overflowX)) {
        left = Math.max(left, clip.left);
        right = Math.min(right, clip.right);
      }
      if (/auto|scroll/.test(style.overflowY)) {
        top = Math.max(top, clip.top);
        bottom = Math.min(bottom, clip.bottom);
      }
    }
    return right - left > 0.5 && bottom - top > 0.5 ? { left, top, right, bottom } : null;
  };
  const rect = (b) => ({
    x: round(b.left),
    y: round(b.top),
    width: round(b.right - b.left),
    height: round(b.bottom - b.top),
  });

  const targets = [];
  const selector = "button, a[href], input, select, [role=button], [role=tab], [role=slider]";
  for (const el of document.querySelectorAll(selector)) {
    const boxes = [el, ...(el.labels ?? [])].filter(visible).map((e) => e.getBoundingClientRect());
    if (!boxes.length) continue;
    const touch = {
      left: Math.min(...boxes.map((b) => b.left)),
      top: Math.min(...boxes.map((b) => b.top)),
      right: Math.max(...boxes.map((b) => b.right)),
      bottom: Math.max(...boxes.map((b) => b.bottom)),
    };
    const shown = through(el, touch);
    if (shown) targets.push({ name: label(el), ...rect(touch), shown: rect(shown) });
  }

  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.replace(/\s+/g, " ").trim();
    const el = node.parentElement;
    if (!text || el.closest("script, style, noscript, option") || !visible(el)) continue;
    if (!through(el, el.getBoundingClientRect())) continue;
    // SVG text is drawn at the scale of its viewBox.
    const scale = el instanceof SVGElement ? (el.getScreenCTM?.()?.a ?? 1) : 1;
    texts.push({
      name: text.slice(0, 40),
      size: round(parseFloat(getComputedStyle(el).fontSize) * scale),
    });
  }

  const untyped = ["checkbox", "radio", "range", "color", "file", "button", "submit", "hidden"];
  const fields = [...document.querySelectorAll("input, select, textarea")]
    .filter((el) => !untyped.includes(el.type) && visible(el))
    .map((el) => ({ name: label(el), size: round(parseFloat(getComputedStyle(el).fontSize)) }));

  const root = document.documentElement;
  return { scrollWidth: root.scrollWidth, scrollHeight: root.scrollHeight, targets, texts, fields };
}

/** Runs inside the page: resolves once it has loaded its data and stopped changing. */
function settled() {
  return new Promise((resolve) => {
    let timer;
    const observer = new MutationObserver(() => wait());
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (document.querySelector(".loading-project")) return wait();
        await document.fonts.ready;
        observer.disconnect();
        resolve(true);
      }, 500);
    };
    observer.observe(document, { subtree: true, childList: true, characterData: true });
    wait();
  });
}

function withTimeout(promise, what) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Sin respuesta: ${what}`)), TIMEOUT);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** Starts its own headless Chrome and speaks the DevTools protocol with it. */
async function openChrome() {
  const profile = await mkdtemp(path.join(tmpdir(), "phone-check-"));
  // Its own process group, so that closing it takes its helper processes too.
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
    ],
    { stdio: ["ignore", "ignore", "pipe"], detached: true },
  );
  const exited = new Promise((resolve) => {
    chrome.once("exit", resolve);
    chrome.once("error", resolve);
  });
  const kill = () => {
    try {
      process.kill(-chrome.pid, "SIGKILL");
    } catch {
      // Already gone.
    }
  };
  const close = async () => {
    kill();
    await exited;
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };
  const interrupted = () => void close().finally(() => process.exit(130));
  process.once("SIGINT", interrupted);
  process.once("SIGTERM", interrupted);
  const stop = async () => {
    process.off("SIGINT", interrupted);
    process.off("SIGTERM", interrupted);
    await close();
  };

  try {
    const address = await withTimeout(
      new Promise((resolve, reject) => {
        let log = "";
        chrome.stderr.on("data", (chunk) => {
          log += chunk;
          const match = /DevTools listening on (ws:\S+)/.exec(log);
          if (match) resolve(match[1]);
        });
        chrome.once("error", reject);
        chrome.once("exit", () => reject(new Error(`Chrome se cerró: ${log.slice(-500)}`)));
      }),
      "Chrome no arrancó",
    );
    const socket = new WebSocket(address);
    await withTimeout(
      new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = () => reject(new Error("No se pudo hablar con Chrome"));
      }),
      "conexión con Chrome",
    );

    let last = 0;
    const waiting = new Map();
    const listeners = new Set();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      const call = waiting.get(message.id);
      if (!call) return listeners.forEach((listener) => listener(message));
      waiting.delete(message.id);
      if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`));
      else call.resolve(message.result);
    };
    socket.onclose = () => {
      for (const call of waiting.values()) call.reject(new Error("Chrome se cerró"));
    };
    const send = (method, params = {}, sessionId) =>
      withTimeout(
        new Promise((resolve, reject) => {
          const id = ++last;
          waiting.set(id, { method, resolve, reject });
          socket.send(JSON.stringify({ id, method, params, sessionId }));
        }),
        method,
      );
    const event = (method, sessionId) =>
      withTimeout(
        new Promise((resolve) => {
          const listener = (message) => {
            if (message.method !== method || message.sessionId !== sessionId) return;
            listeners.delete(listener);
            resolve(message.params);
          };
          listeners.add(listener);
        }),
        method,
      );
    return { send, event, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

/** One step on one screen, in a browser context of its own so nothing saved leaks between them. */
async function measureOne(chrome, url, step, [width, height], shots) {
  const { browserContextId } = await chrome.send("Target.createBrowserContext");
  try {
    const { targetId } = await chrome.send("Target.createTarget", {
      url: "about:blank",
      browserContextId,
    });
    const { sessionId } = await chrome.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (method, params) => chrome.send(method, params, sessionId);
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails)
        throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    const settle = () => evaluate(`(${settled})()`);
    const open = async () => {
      const loaded = chrome.event("Page.loadEventFired", sessionId);
      const { errorText } = await send("Page.navigate", { url: new URL(step.path, url).href });
      if (errorText) throw new Error(`No se pudo abrir ${step.path}: ${errorText}`);
      await loaded;
      await settle();
    };

    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await open();

    if (step.seed) {
      const { root } = await send("DOM.getDocument");
      const { nodeId } = await send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: 'input[type="file"][accept*="json"]',
      });
      if (!nodeId) throw new Error(`${step.path} no tiene dónde importar ${step.seed}`);
      await send("DOM.setFileInputFiles", { nodeId, files: [path.resolve(SEEDS, step.seed)] });
      await settle();
      await open();
    }

    const found = [];
    if (step.act) {
      try {
        await evaluate(step.act);
        await settle();
      } catch (error) {
        found.push(`act falló: ${error.message.split("\n")[0]}`);
      }
    }
    const { scrollWidth, scrollHeight, ...report } = await evaluate(`(${collect})()`);
    found.push(...problems({ page: { width, height, scrollWidth, scrollHeight }, ...report }));

    if (shots) {
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(path.join(shots, `${step.name}-${width}x${height}.png`), data, "base64");
    }
    return found;
  } finally {
    await chrome.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  }
}

/** Measures every step on every screen, several tabs at a time. */
export async function measure(url, steps, shots) {
  if (shots) await mkdir(shots, { recursive: true });
  const jobs = steps.flatMap((step) => SCREENS.map((screen) => ({ step, screen })));
  const chrome = await openChrome();
  try {
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        job.found = await measureOne(chrome, url, job.step, job.screen, shots);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    return jobs;
  } finally {
    await chrome.stop();
  }
}

async function main() {
  const { values } = parseArgs({
    options: { url: { type: "string" }, step: { type: "string" }, shots: { type: "string" } },
  });
  if (!values.url) throw new Error("Falta --url");
  const steps = values.step ? STEPS.filter((step) => step.name === values.step) : STEPS;
  if (!steps.length)
    throw new Error(`No hay paso «${values.step}»: ${STEPS.map((s) => s.name).join(", ")}`);

  let failed = false;
  for (const { step, screen, found } of await measure(values.url, steps, values.shots)) {
    const state = found.length ? `${found.length} problemas` : "bien";
    console.log(
      `\n${step.name} ${screen.join("×")}: ${state}${step.pending ? " (pendiente)" : ""}`,
    );
    for (const problem of found) console.log(`  ${problem}`);
    if (found.length && !step.pending) failed = true;
  }
  process.exitCode = failed ? 1 : 0;
}

const script = process.argv[1];
if (script && import.meta.url === pathToFileURL(await realpath(script)).href) await main();
