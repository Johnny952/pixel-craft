/**
 * Minimal in-memory IndexedDB: one key-value store with atomic transactions (writes land on commit).
 * jsdom has none. `fail` reproduces a browser that refuses to open, read or commit.
 */
export function installFakeIndexedDB() {
  let committed: Map<string, unknown> | null = null;
  const fail = { open: false, read: false, commit: false };
  let openConnections = 0;

  type Request = { result?: unknown; error?: unknown; onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void };

  const connection = () => ({
    createObjectStore: () => { committed ??= new Map(); },
    close: () => { openConnections--; },
    transaction: (_store: string, mode: 'readonly' | 'readwrite' = 'readonly') => {
      if (!committed) throw new DOMException('store missing', 'NotFoundError');
      const draft = new Map(committed);
      const tx: { error: unknown; oncomplete?: () => void; onerror?: () => void; onabort?: () => void; objectStore?: unknown } = { error: null };
      let pending = 0, aborted = false;
      const abort = (error: unknown) => { aborted = true; tx.error = error; tx.onabort?.(); };
      const settle = () => queueMicrotask(() => {
        if (pending || aborted) return;
        if (fail.commit && mode === 'readwrite') { abort(new DOMException('disk full', 'QuotaExceededError')); return; }
        if (mode === 'readwrite') committed = draft;
        tx.oncomplete?.();
      });
      const request = (run: () => unknown) => {
        const r: Request = {};
        pending++;
        queueMicrotask(() => {
          if (aborted) return;
          pending--;
          r.result = run();
          r.onsuccess?.();
          settle();
        });
        return r;
      };
      const write = (run: () => void) => {
        if (mode !== 'readwrite') throw new DOMException('read only', 'ReadOnlyError');
        return request(run);
      };
      tx.objectStore = () => ({
        get: (key: string) => {
          if (!fail.read) return request(() => structuredClone(draft.get(key)));
          const r: Request = { error: new DOMException('unreadable', 'UnknownError') };
          pending++;
          queueMicrotask(() => { r.onerror?.(); tx.onerror?.(); abort(r.error); });
          return r;
        },
        put: (value: unknown, key: string) => { const copy = structuredClone(value); return write(() => draft.set(key, copy)); },
        delete: (key: string) => write(() => { draft.delete(key); }),
      });
      return tx;
    },
  });

  const open = () => {
    const r: Request = {};
    queueMicrotask(() => {
      if (fail.open) { r.error = new DOMException('blocked', 'SecurityError'); r.onerror?.(); return; }
      openConnections++;
      r.result = connection();
      if (!committed) r.onupgradeneeded?.();
      r.onsuccess?.();
    });
    return r;
  };

  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: { open } });
  return {
    fail,
    read: (key: string) => committed?.get(key),
    seed: (key: string, value: unknown) => { (committed ??= new Map()).set(key, value); },
    openConnections: () => openConnections,
  };
}
