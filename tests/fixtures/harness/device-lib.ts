// The functions of the data kept on the phone (#691), put on `window` so that a
// test can call the real ones in a real browser, with its IndexedDB.
import * as data from "../../../src/lib/device-data";
import * as identity from "../../../src/lib/offline-identity";
import * as queue from "../../../src/lib/offline-queue";
import * as guard from "../../../src/lib/supabase/session-guard";
import * as snapshot from "../../../src/lib/today-snapshot";

const api = { ...data, ...identity, ...queue, ...guard, ...snapshot };

declare global {
  interface Window {
    __device: typeof api;
  }
}

window.__device = api;
