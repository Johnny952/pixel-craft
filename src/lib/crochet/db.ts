/** The one key-value store of the app: grid projects and fabrics live in it under different keys. */
const DB = "crochet-studio",
  STORE = "kv";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

/** Runs one transaction and settles only once it is committed or aborted. */
export async function readwrite(run: (store: IDBObjectStore) => void): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.oncomplete = () => res();
      // A full disk aborts the transaction without an error event.
      tx.onabort = () => rej(tx.error ?? new Error("El navegador canceló la operación"));
      run(tx.objectStore(STORE));
    });
  } finally {
    db.close();
  }
}

export function read<T>(store: IDBObjectStore, key: string, then: (value: T | undefined) => void) {
  const request = store.get(key) as IDBRequest<T | undefined>;
  request.onsuccess = () => then(request.result);
}
