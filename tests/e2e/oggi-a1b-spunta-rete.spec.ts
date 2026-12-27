import type { Page, Route } from "@playwright/test";
import { expect, open, test } from "../fixtures/oggi";
import {
  expectDone,
  expectUndone,
  SAVE_FAILED_CHECK,
  seedHome,
  tickTodo,
  undoOf,
} from "../fixtures/oggi-a1b";

// #1062: checks of Oggi with a network that comes and goes. The order of the
// events is forced: each PATCH is held or cut by the test, and the `online`
// event is sent by the test at the chosen moment.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

/** A promise opened by the test */
function gate() {
  let release: () => void = () => {};
  const passed = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { passed, release };
}

/** Gives every PATCH of `todos` to `handle`, with its number (from 1) */
async function onTodoWrites(
  page: Page,
  bodies: string[],
  handle: (route: Route, count: number) => Promise<void>,
) {
  await page.route(/\/rest\/v1\/todos/, async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    bodies.push(route.request().postData() ?? "");
    await handle(route, bodies.length);
  });
}

const backOnline = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("online")));

test("CA-24: la rete torna mentre «Annulla» è ancora in viaggio: la spunta vecchia non riparte e la cosa resta da fare", async ({
  page,
  baseURL,
  casa,
}) => {
  await seedHome(casa);
  await open(page, baseURL, casa, "Marco", { lens: "io" });
  const bodies: string[] = [];
  const undo = gate();
  try {
    await onTodoWrites(page, bodies, async (route, count) => {
      if (count === 1) return route.abort("internetdisconnected");
      if (count === 2) await undo.passed;
      await route.continue();
    });
    const failed = page.waitForEvent(
      "requestfailed",
      (request) =>
        request.method() === "PATCH" &&
        /\/rest\/v1\/todos/.test(request.url()),
    );
    await tickTodo(page).click();
    await failed;
    await undoOf(page, "Fatto:").click();
    await expect.poll(() => bodies.length).toBe(2);
    await backOnline(page);
    const answered = page.waitForResponse(
      (response) =>
        /\/rest\/v1\/todos/.test(response.url()) &&
        response.request().method() === "PATCH",
    );
    undo.release();
    await answered;
    await expectUndone(casa);
    // Only the failed check and «Annulla»: nothing else left the page.
    expect(bodies).toHaveLength(2);
    await expect(tickTodo(page)).toHaveAttribute("aria-checked", "false");
    await expect(page.getByText(SAVE_FAILED_CHECK)).toHaveCount(0);
  } finally {
    undo.release();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});

test("CA-24: la spunta fallisce dopo che la rete è già tornata: riparte subito, senza un altro `online`", async ({
  page,
  baseURL,
  casa,
}) => {
  await seedHome(casa);
  await open(page, baseURL, casa, "Marco", { lens: "io" });
  const bodies: string[] = [];
  const tick = gate();
  try {
    await onTodoWrites(page, bodies, async (route, count) => {
      if (count > 1) return route.continue();
      await tick.passed;
      await route.abort("internetdisconnected");
    });
    await tickTodo(page).click();
    await expect.poll(() => bodies.length).toBe(1);
    await backOnline(page);
    tick.release();
    await expectDone(casa);
    // One retry, not a loop.
    expect(bodies).toHaveLength(2);
    await expect(page.getByText(SAVE_FAILED_CHECK)).toHaveCount(0);
  } finally {
    tick.release();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});
