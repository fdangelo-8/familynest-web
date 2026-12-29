/**
 * The one IndexedDB database of the origin that holds family data on the phone
 * (#691 F7b): the copy of Oggi (`snapshot`, one entry) and the queue of what
 * waits for the network (`queue`). Never `caches`, cookies, `localStorage` or
 * `sessionStorage`; no token, header or session id goes in.
 *
 * The name is written by hand in `brand.ts`, not built from `BRAND`.
 *
 * Every operation opens its own connection and closes it: the browser keeps the
 * requests on one database in order, so a deletion asked after a write always
 * removes what that write left. Nothing here throws.
 */

import { DEVICE_NAMES } from "@/lib/brand";

export const DEVICE_DB_NAME = DEVICE_NAMES.database;
export const SNAPSHOT_STORE = "snapshot";
export const QUEUE_STORE = "queue";

export type StoreName = typeof SNAPSHOT_STORE | typeof QUEUE_STORE;

const VERSION = 1;

function factory(): IDBFactory | null {
  try {
    return typeof indexedDB === "undefined" ? null : indexedDB;
  } catch {
    return null;
  }
}

function open(): Promise<IDBDatabase | null> {
  const idb = factory();
  if (!idb) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = idb.open(DEVICE_DB_NAME, VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
          db.createObjectStore(SNAPSHOT_STORE);
        }
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          db.createObjectStore(QUEUE_STORE, { keyPath: "id" });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        // A deletion is waiting: let it go.
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export type StoreResult<T> = { ok: true; value: T } | { ok: false };

/**
 * Runs one transaction on a store. `run` queues its requests and gives back a
 * function that reads the result once the transaction is complete.
 */
export async function inStore<T>(
  name: StoreName,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => () => T,
): Promise<StoreResult<T>> {
  const db = await open();
  if (!db) return { ok: false };
  try {
    return await new Promise<StoreResult<T>>((resolve) => {
      const transaction = db.transaction(name, mode);
      const result = run(transaction.objectStore(name));
      transaction.oncomplete = () => resolve({ ok: true, value: result() });
      transaction.onerror = () => resolve({ ok: false });
      transaction.onabort = () => resolve({ ok: false });
    });
  } catch {
    return { ok: false };
  } finally {
    db.close();
  }
}

/** Removes the whole database. Resolves also when the browser refuses. */
export function deleteDeviceDatabase(): Promise<void> {
  const idb = factory();
  if (!idb) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      const request = idb.deleteDatabase(DEVICE_DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      // Another connection is still open: the deletion stays queued.
      request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}
