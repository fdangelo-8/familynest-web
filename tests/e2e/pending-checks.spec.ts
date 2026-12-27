import { expect, test } from "@playwright/test";
import {
  getPendingCheck,
  hasPendingCheck,
  setPendingCheck,
  type SendCheck,
} from "../../src/lib/pending-checks";

// Single writer of the checkmarks (#949): pure rules, no server needed. The
// tests share the module memory, so they run one after the other and each
// uses its own row id.

test.describe.configure({ mode: "serial" });

type Call = { checked: boolean; keepalive: boolean };
type Deferred = { resolve: (o: "ok" | "network" | "rejected") => void };

type FakeWindow = EventTarget;
const g = globalThis as unknown as {
  window?: FakeWindow;
  document?: EventTarget & { visibilityState: string };
};

test.beforeAll(() => {
  g.window = new EventTarget();
  g.document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
  });
});

test.afterAll(() => {
  delete g.window;
  delete g.document;
});

/** A sender that records the calls and answers when the test says so. */
function manualSender() {
  const calls: Call[] = [];
  const pending: Deferred[] = [];
  const send: SendCheck = ({ checked, keepalive }) => {
    calls.push({ checked, keepalive });
    return new Promise((resolve) => pending.push({ resolve }));
  };
  // Literal indexes (0 to 2) are safe in these tests: each one is sent before
  // the test answers it.
  return {
    send,
    calls,
    pending: pending as unknown as Record<0 | 1 | 2, Deferred>,
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

test("writes at once and reports ok", async () => {
  const s = manualSender();
  const done = setPendingCheck("shopping_items", "row-1", true, s.send);
  expect(s.calls).toEqual([{ checked: true, keepalive: false }]);
  expect(hasPendingCheck("shopping_items", "row-1")).toBe(true);
  expect(getPendingCheck("shopping_items", "row-1")).toBe(true);
  s.pending[0].resolve("ok");
  expect(await done).toBe("ok");
  expect(hasPendingCheck("shopping_items", "row-1")).toBe(false);
  expect(getPendingCheck("shopping_items", "row-1")).toBeUndefined();
});

test("a second choice waits for the answer, then the last one is sent", async () => {
  const s = manualSender();
  const first = setPendingCheck("todos", "row-2", true, s.send);
  const second = setPendingCheck("todos", "row-2", false, s.send);
  // One request at a time for the same row.
  expect(s.calls).toHaveLength(1);
  expect(await first).toBe("superseded");
  s.pending[0].resolve("ok");
  await tick();
  expect(s.calls).toEqual([
    { checked: true, keepalive: false },
    { checked: false, keepalive: false },
  ]);
  s.pending[1].resolve("ok");
  expect(await second).toBe("ok");
  expect(hasPendingCheck("todos", "row-2")).toBe(false);
});

test("repeated taps: only the last state reaches the database", async () => {
  const s = manualSender();
  const results = [
    setPendingCheck("todos", "row-3", true, s.send),
    setPendingCheck("todos", "row-3", false, s.send),
    setPendingCheck("todos", "row-3", true, s.send),
  ];
  s.pending[0].resolve("ok");
  await tick();
  // Same state as the one just answered: sent again only if it differs from
  // the request in flight; here the first one was `true` and the last is
  // `true`, so nothing else is needed.
  expect(s.calls).toEqual([{ checked: true, keepalive: false }]);
  expect(await results[2]).toBe("ok");
  expect(await results[0]).toBe("superseded");
  expect(await results[1]).toBe("superseded");
});

test("an odd/even number of taps ends in the right state", async () => {
  const s = manualSender();
  const last = [true, false, true, false].map((checked) =>
    setPendingCheck("shopping_items", "row-4", checked, s.send),
  );
  s.pending[0].resolve("ok");
  await tick();
  expect(s.calls.at(-1)).toEqual({ checked: false, keepalive: false });
  s.pending[1].resolve("ok");
  expect(await last[3]).toBe("ok");
});

test("hidden, visible again, new tap: the old keepalive cannot arrive last", async () => {
  const s = manualSender();
  void setPendingCheck("todos", "row-5", true, s.send);
  const second = setPendingCheck("todos", "row-5", false, s.send);
  // Hidden: the final state (false) leaves with keepalive.
  g.document!.visibilityState = "hidden";
  g.document!.dispatchEvent(new Event("visibilitychange"));
  g.document!.visibilityState = "visible";
  expect(s.calls).toEqual([
    { checked: true, keepalive: false },
    { checked: false, keepalive: true },
  ]);
  // Back in the page: the user taps again (true).
  let settled = false;
  const third = setPendingCheck("todos", "row-5", true, s.send).then((o) => {
    settled = true;
    return o;
  });
  expect(await second).toBe("superseded");
  // The normal answer comes first, the keepalive (false) is still on its way.
  s.pending[0].resolve("ok");
  await tick();
  // Nothing new is sent and no outcome is given while the keepalive flies.
  expect(s.calls).toHaveLength(2);
  expect(settled).toBe(false);
  s.pending[1].resolve("ok");
  await tick();
  // Then the final state (true) is sent again, after the keepalive.
  expect(s.calls).toHaveLength(3);
  expect(s.calls[2]).toEqual({ checked: true, keepalive: false });
  expect(settled).toBe(false);
  s.pending[2].resolve("ok");
  expect(await third).toBe("ok");
  expect(hasPendingCheck("todos", "row-5")).toBe(false);
});

test("a new tap waits for the keepalive in flight before it is sent", async () => {
  const s = manualSender();
  void setPendingCheck("todos", "row-5b", true, s.send);
  void setPendingCheck("todos", "row-5b", false, s.send);
  g.document!.visibilityState = "hidden";
  g.document!.dispatchEvent(new Event("visibilitychange"));
  g.document!.visibilityState = "visible";
  const last = setPendingCheck("todos", "row-5b", true, s.send);
  s.pending[0].resolve("ok");
  await tick();
  expect(s.calls).toHaveLength(2);
  s.pending[1].resolve("ok");
  await tick();
  s.pending[2].resolve("ok");
  expect(await last).toBe("ok");
});

test("hidden with the same state in flight still sends one keepalive (#988)", async () => {
  const s = manualSender();
  const done = setPendingCheck("todos", "row-5c", true, s.send);
  g.document!.visibilityState = "hidden";
  g.document!.dispatchEvent(new Event("visibilitychange"));
  g.window!.dispatchEvent(new Event("pagehide"));
  g.document!.visibilityState = "visible";
  // The normal request would be aborted by the browser: the keepalive saves it.
  expect(s.calls).toEqual([
    { checked: true, keepalive: false },
    { checked: true, keepalive: true },
  ]);
  s.pending[0].resolve("ok");
  s.pending[1].resolve("ok");
  expect(await done).toBe("ok");
});

test("normal request fails but the keepalive with the same state is ok: the page gets ok", async () => {
  const s = manualSender();
  const done = setPendingCheck("todos", "row-5f", true, s.send);
  g.document!.visibilityState = "hidden";
  g.document!.dispatchEvent(new Event("visibilitychange"));
  g.document!.visibilityState = "visible";
  expect(s.calls).toEqual([
    { checked: true, keepalive: false },
    { checked: true, keepalive: true },
  ]);
  s.pending[0].resolve("network");
  s.pending[1].resolve("ok");
  expect(await done).toBe("ok");
  expect(hasPendingCheck("todos", "row-5f")).toBe(false);
  // Nothing is sent again.
  await tick();
  expect(s.calls).toHaveLength(2);
});

test("normal and keepalive both fail: the page gets network", async () => {
  const s = manualSender();
  const done = setPendingCheck("todos", "row-5g", true, s.send);
  g.window!.dispatchEvent(new Event("pagehide"));
  s.pending[0].resolve("network");
  s.pending[1].resolve("network");
  expect(await done).toBe("network");
});

test("tap then immediate reload with a slow database: the write is saved (#988)", async () => {
  // A fake database that takes 1 s to apply a write. A normal request is
  // aborted by the page going away; a keepalive request survives.
  const database = new Map<string, boolean>();
  const writes: Promise<void>[] = [];
  let pageGone = false;
  const send: SendCheck = ({ id, checked, keepalive }) =>
    new Promise((resolve) => {
      const write = new Promise<void>((done) => {
        setTimeout(() => {
          if (!pageGone || keepalive) database.set(id, checked);
          done();
        }, 1000);
      });
      writes.push(write);
      void write.then(() => resolve("ok"));
    });
  void setPendingCheck("todos", "row-5e", true, send);
  // Reload right after the tap.
  g.window!.dispatchEvent(new Event("pagehide"));
  pageGone = true;
  await Promise.all(writes);
  expect(database.get("row-5e")).toBe(true);
});

test("hidden then pagehide sends the same keepalive only once", async () => {
  const s = manualSender();
  void setPendingCheck("todos", "row-5d", true, s.send);
  const last = setPendingCheck("todos", "row-5d", false, s.send);
  g.document!.visibilityState = "hidden";
  g.document!.dispatchEvent(new Event("visibilitychange"));
  g.window!.dispatchEvent(new Event("pagehide"));
  g.document!.visibilityState = "visible";
  expect(s.calls.filter((c) => c.keepalive)).toHaveLength(1);
  s.pending[0].resolve("ok");
  await tick();
  s.pending[1].resolve("ok");
  await tick();
  s.pending[2]?.resolve("ok");
  expect(await last).toBe("ok");
});

test("different rows do not wait for each other", async () => {
  const s = manualSender();
  void setPendingCheck("shopping_items", "row-6a", true, s.send);
  void setPendingCheck("shopping_items", "row-6b", true, s.send);
  expect(s.calls).toHaveLength(2);
  s.pending[0].resolve("ok");
  s.pending[1].resolve("ok");
  await tick();
});

test("the same id in two tables is two rows", async () => {
  const s = manualSender();
  void setPendingCheck("todos", "row-7", true, s.send);
  void setPendingCheck("shopping_items", "row-7", true, s.send);
  expect(s.calls).toHaveLength(2);
  s.pending[0].resolve("ok");
  s.pending[1].resolve("ok");
  await tick();
});

test("network and rejected outcomes reach the page and clear the entry", async () => {
  const net = manualSender();
  const a = setPendingCheck("todos", "row-8a", true, net.send);
  net.pending[0].resolve("network");
  expect(await a).toBe("network");
  expect(hasPendingCheck("todos", "row-8a")).toBe(false);

  const rej = manualSender();
  const b = setPendingCheck("todos", "row-8b", true, rej.send);
  rej.pending[0].resolve("rejected");
  expect(await b).toBe("rejected");
  expect(hasPendingCheck("todos", "row-8b")).toBe(false);

  const boom: SendCheck = () => Promise.reject(new Error("boom"));
  expect(await setPendingCheck("todos", "row-8c", true, boom)).toBe("network");
});

test("on pagehide the final state is sent with keepalive", async () => {
  const s = manualSender();
  void setPendingCheck("shopping_items", "row-9", true, s.send);
  const last = setPendingCheck("shopping_items", "row-9", false, s.send);
  g.window!.dispatchEvent(new Event("pagehide"));
  expect(s.calls).toEqual([
    { checked: true, keepalive: false },
    { checked: false, keepalive: true },
  ]);
  s.pending[0].resolve("ok");
  await tick();
  s.pending[1].resolve("ok");
  await tick();
  s.pending[2]?.resolve("ok");
  expect(await last).toBe("ok");
});

test("when the page becomes hidden the final state is sent with keepalive", async () => {
  const s = manualSender();
  void setPendingCheck("todos", "row-10", true, s.send);
  const last = setPendingCheck("todos", "row-10", false, s.send);
  g.document!.visibilityState = "visible";
  g.document!.dispatchEvent(new Event("visibilitychange"));
  expect(s.calls).toHaveLength(1);
  g.document!.visibilityState = "hidden";
  g.document!.dispatchEvent(new Event("visibilitychange"));
  expect(s.calls).toEqual([
    { checked: true, keepalive: false },
    { checked: false, keepalive: true },
  ]);
  g.document!.visibilityState = "visible";
  s.pending[0].resolve("ok");
  await tick();
  s.pending[1].resolve("ok");
  await tick();
  s.pending[2]?.resolve("ok");
  expect(await last).toBe("ok");
});

test("a finished row is not sent again on exit", async () => {
  const s = manualSender();
  const done = setPendingCheck("todos", "row-11", true, s.send);
  s.pending[0].resolve("ok");
  await done;
  g.window!.dispatchEvent(new Event("pagehide"));
  expect(s.calls).toHaveLength(1);
});

test("stores nothing in the browser", async () => {
  const store = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(g, "localStorage");
  Object.defineProperty(g, "localStorage", {
    configurable: true,
    value: {
      setItem: (k: string, v: string) => store.set(k, v),
      getItem: (k: string) => store.get(k) ?? null,
    },
  });
  const s = manualSender();
  const done = setPendingCheck("todos", "row-12", true, s.send);
  g.window!.dispatchEvent(new Event("pagehide"));
  s.pending[0].resolve("ok");
  s.pending[1].resolve("ok");
  await done;
  expect(store.size).toBe(0);
  if (original) Object.defineProperty(g, "localStorage", original);
  else delete (g as { localStorage?: unknown }).localStorage;
});
