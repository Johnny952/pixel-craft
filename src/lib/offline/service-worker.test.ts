import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import source from "./service-worker.js?raw";
import { offlineFiles, renderServiceWorker } from "./render-service-worker";

const ORIGIN = "https://taller.test";
const FONT = "https://fonts.gstatic.com/s/manrope.woff2";
type Listener = (event: Record<string, unknown>) => void;
type Req = { url: string; method: string; mode: string };

/** Cache Storage keyed by absolute URL, enough for what the worker uses. */
class FakeCaches {
  stores = new Map<string, Map<string, Response>>();
  async open(name: string) {
    const store = this.stores.get(name) ?? new Map<string, Response>();
    this.stores.set(name, store);
    const key = (r: string | { url: string }) =>
      new URL(typeof r === "string" ? r : r.url, ORIGIN).href;
    return {
      match: async (r: string | Req) => store.get(key(r))?.clone(),
      put: async (r: string | Req, response: Response) => void store.set(key(r), response),
      addAll: async (requests: Req[]) => {
        const all = await Promise.all(
          requests.map(async (r) => [key(r), await network(r)] as const),
        );
        if (all.some(([, r]) => !r.ok)) throw new TypeError("addAll");
        for (const [k, r] of all) store.set(k, r);
      },
    };
  }
  async keys() {
    return [...this.stores.keys()];
  }
  async delete(name: string) {
    return this.stores.delete(name);
  }
}

let caches: FakeCaches;
let network: (request: Req | string) => Promise<Response>;
const claim = vi.fn(async () => {});
const files = [
  "/",
  "/imagen",
  "/imagen?paso=tejer",
  "/tejidos",
  "/tejidos?paso=tejer",
  "/assets/app-1.js",
];
const online = async (r: Req | string) =>
  new Response(`red ${typeof r === "string" ? r : r.url}`);
const offline = async () => {
  throw new TypeError("Failed to fetch");
};

function start(version = "v1", list = files) {
  const listeners: Record<string, Listener> = {};
  const self = {
    location: { origin: ORIGIN },
    clients: { claim },
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
  };
  class FakeRequest {
    method = "GET";
    mode = "cors";
    url: string;
    constructor(url: string) {
      this.url = new URL(url, ORIGIN).href;
    }
  }
  new Function("self", "caches", "fetch", "Request", renderServiceWorker(source, list, version))(
    self,
    caches,
    (r: Req | string) => network(r),
    FakeRequest,
  );
  const lifecycle = async (type: string) => {
    let work: unknown;
    listeners[type]!({ waitUntil: (p: unknown) => (work = p) });
    await work;
  };
  const get = async (path: string, init: Partial<Req> = {}) => {
    let answer: Promise<Response> | undefined;
    const request = { url: new URL(path, ORIGIN).href, method: "GET", mode: "cors", ...init };
    listeners["fetch"]!({ request, respondWith: (p: Promise<Response>) => (answer = p) });
    return answer && (await answer).text();
  };
  return { lifecycle, get, visit: (path: string) => get(path, { mode: "navigate" }) };
}

async function installed(list = files) {
  const sw = start("v1", list);
  network = async (r) => new Response(`copia ${typeof r === "string" ? r : r.url}`);
  await sw.lifecycle("install");
  await sw.lifecycle("activate");
  network = online;
  return sw;
}

beforeEach(() => {
  caches = new FakeCaches();
  network = online;
});
afterEach(() => vi.useRealTimers());

describe("service worker", () => {
  it("opens the app and its files without a connection", async () => {
    const sw = await installed();
    network = offline;
    expect(await sw.visit("/imagen?paso=tejer")).toBe(`copia ${ORIGIN}/imagen?paso=tejer`);
    expect(await sw.get("/assets/app-1.js")).toBe(`copia ${ORIGIN}/assets/app-1.js`);
  });

  it("opens the start page when the address has an unknown query", async () => {
    const sw = await installed();
    network = offline;
    expect(await sw.visit("/?utm=x")).toBe(`copia ${ORIGIN}/`);
  });

  it("sin conexión, /?phase=2 responde con la copia de /", async () => {
    const sw = await installed();
    network = offline;
    expect(await sw.visit("/?phase=2")).toBe(`copia ${ORIGIN}/`);
  });

  it("opens each section on its own page without a connection", async () => {
    const sw = await installed();
    network = offline;
    expect(await sw.visit("/tejidos")).toBe(`copia ${ORIGIN}/tejidos`);
    expect(await sw.visit("/tejidos?paso=tejer")).toBe(`copia ${ORIGIN}/tejidos?paso=tejer`);
    expect(await sw.visit("/tejidos?paso=nada&utm=x")).toBe(`copia ${ORIGIN}/tejidos`);
    expect(await sw.visit("/")).toBe(`copia ${ORIGIN}/`);
    expect(await sw.visit("/otra-pagina")).toBeUndefined();
    expect(await sw.visit("/tejidos/otra")).toBeUndefined();
  });

  it("takes over from a version that did not have the fabrics", async () => {
    await installed(["/", "/?phase=2", "/assets/app-1.js"]);
    const next = start("v2");
    network = async (r) => new Response(`nueva ${(r as Req).url}`);
    await next.lifecycle("install");
    await next.lifecycle("activate");
    expect(await next.visit("/tejidos")).toBe(`nueva ${ORIGIN}/tejidos`);
    network = offline;
    expect(await next.visit("/tejidos?paso=tejer")).toBe(`nueva ${ORIGIN}/tejidos?paso=tejer`);
    expect(await next.visit("/")).toBe(`nueva ${ORIGIN}/`);
    expect(await next.get("/assets/app-1.js")).toBe(`nueva ${ORIGIN}/assets/app-1.js`);
  });

  it("prefers the published page while there is a connection", async () => {
    const sw = await installed();
    expect(await sw.visit("/")).toBe(`red ${ORIGIN}/`);
  });

  it("uses the saved page when the server is failing", async () => {
    const sw = await installed();
    network = async () => new Response("caído", { status: 502 });
    expect(await sw.visit("/")).toBe(`copia ${ORIGIN}/`);
  });

  it("does not wait forever on a connection that never answers", async () => {
    const sw = await installed();
    vi.useFakeTimers();
    network = () => new Promise(() => {});
    const page = sw.visit("/");
    await vi.advanceTimersByTimeAsync(4000);
    expect(await page).toBe(`copia ${ORIGIN}/`);
  });

  it("installs nothing if a file is missing", async () => {
    const sw = start();
    network = async (r) =>
      new Response("", { status: (r as Req).url.endsWith(".js") ? 404 : 200 });
    await expect(sw.lifecycle("install")).rejects.toThrow();
  });

  it("removes the previous version but keeps fonts and other apps' caches", async () => {
    const old = await installed();
    await old.get(FONT);
    await caches.open("ajena");
    const next = start("v2");
    await next.lifecycle("install");
    expect(await caches.keys()).toContain("punto-a-punto-v1");
    await next.lifecycle("activate");
    expect((await caches.keys()).sort()).toEqual([
      "ajena",
      "punto-a-punto-fonts",
      "punto-a-punto-v2",
    ]);
  });

  it("keeps the fonts it has already loaded", async () => {
    const sw = await installed();
    await sw.get(FONT);
    network = offline;
    expect(await sw.get(FONT)).toBe(`red ${FONT}`);
  });

  it("leaves every other request alone", async () => {
    const sw = await installed();
    expect(await sw.get("/", { method: "POST" })).toBeUndefined();
    expect(await sw.get("https://otro.test/a.js")).toBeUndefined();
    expect(await sw.visit("/otra-pagina")).toBeUndefined();
  });
});

describe("offlineFiles", () => {
  it("saves every step, the build and the public files, without source maps or robots", () => {
    const files = offlineFiles(["assets/a.js", "assets/a.js.map"], ["icon.png", "robots.txt"]);
    expect(files).toEqual(
      expect.arrayContaining(["/", "/imagen", "/tejidos", "/assets/a.js", "/icon.png"]),
    );
    expect(files.filter((f) => /\.map$|robots/.test(f))).toEqual([]);
  });

  it("cambia las direcciones viejas por los pasos nuevos", () => {
    expect(offlineFiles([], [])).toEqual(
      expect.arrayContaining([
        "/",
        "/imagen",
        "/tejidos",
        "/imagen?paso=tejer",
        "/tejidos?paso=tejer",
      ]),
    );
    expect(offlineFiles([], []).some((f) => /phase=|etapa=/.test(f))).toBe(false);
  });
});
