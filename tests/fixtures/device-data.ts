import type { Page, Route } from "@playwright/test";
import { CORS } from "./casa";
import { bundleEntry } from "./component-harness";

// Helpers of the tests of #691: the installed app, the database of the phone
// read and written with raw `indexedDB`, and the sending of `create_event`.

export const DB_NAME = "familynest-device";
export const TITLE = "Dentista Tommaso";

/** «Installed»: `display-mode: standalone` is true, as on the Home screen. */
export async function installApp(page: Page) {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      const list = original(query);
      if (!query.includes("display-mode: standalone")) return list;
      return new Proxy(list, {
        get: (target, key) => {
          if (key === "matches") return true;
          const value = Reflect.get(target, key) as unknown;
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    };
  });
}

let bundle: string | undefined;

/** The real functions of `src/lib` on `window.__device` of the page shown. */
export async function injectDeviceLib(page: Page) {
  bundle ??= bundleEntry("tests/fixtures/harness/device-lib.ts");
  await page.addScriptTag({ content: bundle });
}

/** A public page with those functions. */
export async function openDeviceLib(page: Page, path = "/privacy") {
  await page.goto(path);
  await page.locator("h1").first().waitFor();
  await injectDeviceLib(page);
}

const emptyLens = {
  counts: { events: 0, todos: 0, shopping: 0 },
  dayTitle: "",
  day: [],
  tomorrow: [],
  tiles: [],
};

/** A valid copy of Oggi (#691 CA-2), saved at `savedAt` for three hours. */
export function snapshotOf(householdId: string, meId: string, savedAt: Date) {
  return {
    version: 1,
    savedAt: savedAt.toISOString(),
    expiresAt: new Date(savedAt.getTime() + 3 * 3600_000).toISOString(),
    dayKey: savedAt.toISOString().slice(0, 10),
    householdId,
    meId,
    people: [{ id: meId, name: "Marco", color: "pomodoro", initials: "M" }],
    lenses: { io: emptyLens, nest: emptyLens },
  };
}

/** The entry `today` as the app writes it: the owner beside the copy (#1192). */
export function storedCopy(userId: string, snapshot: unknown) {
  return { userId, snapshot };
}

/**
 * A saved session of `userId` that only the browser reads: for the tests that
 * call the functions of the phone with no account. It is not a real token.
 */
export async function fakeSession(page: Page, userId: string) {
  const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname;
  const session = JSON.stringify({ user: { id: userId } });
  await page.evaluate(
    (cookie) => {
      document.cookie = cookie;
    },
    `sb-${host.split(".")[0]}-auth-token=base64-${Buffer.from(session).toString("base64url")}; Path=/`,
  );
}

export type Deposit = { snapshot: unknown[]; queue: Record<string, unknown>[] };

/** What the phone holds. Call it from any page of the app's origin. */
export function readDeposit(page: Page): Promise<Deposit> {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("snapshot");
        request.result.createObjectStore("queue", { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const all = (store: string) =>
      new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const result = {
      snapshot: await all("snapshot"),
      queue: (await all("queue")) as Record<string, unknown>[],
    };
    db.close();
    return result;
  }, DB_NAME);
}

/** Writes entries straight in the database, as the app would have left them. */
export async function seedDeposit(
  page: Page,
  content: { snapshot?: unknown; queue?: unknown[] },
) {
  await page.evaluate(
    async ({ name, snapshot, queue }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore("snapshot");
          request.result.createObjectStore("queue", { keyPath: "id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["snapshot", "queue"], "readwrite");
        if (snapshot) tx.objectStore("snapshot").put(snapshot, "today");
        for (const entry of queue ?? []) tx.objectStore("queue").put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { name: DB_NAME, ...content },
  );
}

/** An entry of the queue, as `enqueue` writes it. */
export function queuedEvent(input: {
  householdId: string;
  meId: string;
  createdAt: Date;
  title?: string;
}) {
  const id = crypto.randomUUID();
  return {
    id,
    type: "create_event",
    params: {
      p_title: input.title ?? TITLE,
      p_starts_at: "2026-10-22T14:00:00.000Z",
      p_ends_at: "2026-10-22T15:00:00.000Z",
      p_visibility: "household",
      p_member_ids: [input.meId],
    },
    householdId: input.householdId,
    meId: input.meId,
    createdAt: input.createdAt.toISOString(),
    clientRequestId: crypto.randomUUID(),
  };
}

export const CREATE_EVENT = "**/rest/v1/rpc/create_event";

/**
 * The reads a day of the calendar makes when it reads itself again, as
 * «METHOD path»: `list_*` and, since #1113, the late linked calendars. Without
 * network they are the only calls allowed to leave.
 */
export const DAY_READ =
  /^POST \/rest\/v1\/rpc\/(list_\w+|household_stale_calendar_accounts)$/;

/** The bodies of the `create_event` calls that leave the page. */
export function recordCreates(page: Page): Record<string, unknown>[] {
  const bodies: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().includes("/rest/v1/rpc/create_event")
    ) {
      bodies.push(request.postDataJSON() as Record<string, unknown>);
    }
  });
  return bodies;
}

/** Answers a call with an error, preflight included. */
export async function refuse(route: Route, status: number, code: string) {
  if (route.request().method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: CORS });
    return;
  }
  await route.fulfill({
    status,
    headers: CORS,
    contentType: "application/json",
    body: JSON.stringify({ code, message: "fake" }),
  });
}
