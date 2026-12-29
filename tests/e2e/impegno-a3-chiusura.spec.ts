import type { Page } from "@playwright/test";
import {
  buttonOf,
  confirmDialog,
  detailPath,
  expect,
  instant,
  test,
  toastOf,
  type CasaNest,
} from "../fixtures/impegni";
import { addDays, dayNumber, romeDay, weekdayName } from "../fixtures/casa";
import { weekLinks } from "../fixtures/percorso-impegni";

// Impegno (A3, #536): the cases that `impegno-a3.spec.ts` leaves out.
// CA-29 (tab closed or app in the background during the 5 seconds), CA-43
// («Annulla» of the message reached with Tab, `role="status"`) and CA-44
// (computer: sidebar and centred column). CA-20 (imported event) is in
// `impegno-a3-importato.spec.ts`. CA-12, CA-13 and CA-17 wait for A2 (#535) and
// CA-32 and CA-34 for #824, by decision on #536.

test.use({ locale: "it-IT", reducedMotion: "reduce" });
test.describe.configure({ timeout: 120_000 });

const NUOTO = "Nuoto Leo";
const FIRST = addDays(romeDay(), 7);
const SECOND = addDays(FIRST, 7);
const THIRD = addDays(FIRST, 14);
const UNTIL = addDays(FIRST, 70);

const isoWeekday = (day: string) => {
  const index = new Date(`${day}T12:00:00Z`).getUTCDay();
  return index === 0 ? 7 : index;
};

/** The weekly nuoto of Leo, created with the session of Giulia. */
async function createNuoto(nest: CasaNest): Promise<string> {
  const user = nest.users["Giulia"];
  const leo = nest.members["Leo"];
  const paolo = nest.members["Paolo"];
  const giulia = nest.members["Giulia"];
  if (!user || !leo || !paolo || !giulia) throw new Error("Nest di prova");
  const { data, error } = await user.client.rpc("create_event", {
    p_title: NUOTO,
    p_starts_at: instant(FIRST, "17:00").toISOString(),
    p_ends_at: instant(FIRST, "18:30").toISOString(),
    p_visibility: "household",
    p_member_ids: [leo],
    p_location: "Piscina comunale",
    p_escort_member_id: paolo,
    p_pickup_member_id: giulia,
    p_recurrence: "weekly",
    p_recurrence_weekdays: [isoWeekday(FIRST)],
    p_recurrence_until: UNTIL,
  });
  if (error || typeof data !== "string") {
    throw new Error(`Impegno di prova non creato (${error?.code ?? "?"})`);
  }
  return data;
}

/** How many occurrences of `day` the database still has (a session of its own). */
async function stillThere(nest: CasaNest, id: string, day: string) {
  const user = nest.users["Giulia"];
  if (!user) throw new Error("Giulia senza account");
  const { data, error } = await user.client.rpc("get_event_occurrence", {
    p_event_id: id,
    p_day: day,
  });
  if (error) throw new Error("Lettura dell'impegno di prova fallita");
  return Array.isArray(data) ? data.length : 0;
}

/**
 * Remembers, in the page, every call to `delete_event_occurrence` and whether
 * it was made with `keepalive` (Playwright does not show that flag).
 */
async function recordDeleteCalls(page: Page) {
  await page.addInitScript(() => {
    const calls: { keepalive: boolean }[] = [];
    (window as unknown as { __deleteCalls: typeof calls }).__deleteCalls =
      calls;
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      if (url.includes("/rpc/delete_event_occurrence")) {
        calls.push({ keepalive: init?.keepalive === true });
      }
      return original(input, init);
    };
  });
}

const deleteCalls = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __deleteCalls?: { keepalive: boolean }[] })
        .__deleteCalls ?? [],
  );

/** Opens `day` of the nuoto as Giulia and confirms «Solo …» or «Questo e …». */
async function confirmDeletion(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  id: string,
  day: string,
  choice: string,
) {
  await nest.signIn(page, baseURL, "Giulia");
  await page.goto(detailPath(id, day));
  await page.getByRole("button", { name: "Elimina l'impegno" }).click();
  await buttonOf(confirmDialog(page), choice).click();
  await expect(page).toHaveURL(/\/calendario\?settimana=/);
  await expect(toastOf(page, /Eliminato/)).toBeVisible();
}

const soloSecond = `Solo ${weekdayName(SECOND)} ${dayNumber(SECOND)}`;

test.describe("CA-29: la scheda si chiude prima dei 5 secondi", () => {
  test("CA-29: all'uscita dalla pagina la richiesta parte subito con keepalive e toglie solo il giorno scelto", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await recordDeleteCalls(page);
    await confirmDeletion(page, baseURL, bianchi, id, SECOND, soloSecond);
    expect(await deleteCalls(page)).toEqual([]);

    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));

    // Still inside the 5 seconds: the message is on screen and the request
    // has left with `keepalive` (after the timer it would be a plain one).
    await expect.poll(async () => (await deleteCalls(page)).length).toBe(1);
    expect(await deleteCalls(page)).toEqual([{ keepalive: true }]);
    // A session of its own does not find the occurrence of that day.
    await expect.poll(() => stillThere(bianchi, id, SECOND)).toBe(0);
    expect(await stillThere(bianchi, id, FIRST)).toBe(1);
    expect(await stillThere(bianchi, id, THIRD)).toBe(1);
  });

  test("CA-29: chiudendo davvero la scheda un'altra sessione non trova l'occorrenza", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await confirmDeletion(page, baseURL, bianchi, id, SECOND, soloSecond);
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
    await page.close();
    await expect
      .poll(() => stillThere(bianchi, id, SECOND), { timeout: 15_000 })
      .toBe(0);
    expect(await stillThere(bianchi, id, FIRST)).toBe(1);
    expect(await stillThere(bianchi, id, THIRD)).toBe(1);
  });

  test("CA-29: con «Questo e tutti i prossimi» chiudere la scheda toglie quel giorno e i seguenti, non i precedenti", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await recordDeleteCalls(page);
    await confirmDeletion(
      page,
      baseURL,
      bianchi,
      id,
      SECOND,
      "Questo e tutti i prossimi",
    );
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    await expect.poll(() => stillThere(bianchi, id, SECOND)).toBe(0);
    expect(await deleteCalls(page)).toEqual([{ keepalive: true }]);
    expect(await stillThere(bianchi, id, THIRD)).toBe(0);
    expect(await stillThere(bianchi, id, FIRST)).toBe(1);
  });

  test("CA-29: app in secondo piano e ritorno: la richiesta parte e il messaggio si chiude", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await recordDeleteCalls(page);
    await confirmDeletion(page, baseURL, bianchi, id, SECOND, soloSecond);
    const setVisibility = (state: "hidden" | "visible") =>
      page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          get: () => value,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }, state);

    await setVisibility("hidden");
    await expect.poll(async () => (await deleteCalls(page)).length).toBe(1);
    expect(await deleteCalls(page)).toEqual([{ keepalive: true }]);
    await expect.poll(() => stillThere(bianchi, id, SECOND)).toBe(0);
    expect(await stillThere(bianchi, id, THIRD)).toBe(1);

    // Back from the background: «Annulla» would do nothing, the message goes.
    await setVisibility("visible");
    await expect(toastOf(page, /Eliminato/)).toBeHidden();
  });

  test("CA-29: una volta spostata a un altro giorno si nasconde e si toglie nel suo giorno", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    // The occurrence of SECOND moves by itself to the day after: the day of
    // what is on screen (`toDayKey(startsAt)`) is not the one of the series.
    const movedDay = addDays(SECOND, 1);
    const giulia = bianchi.users["Giulia"];
    const paolo = bianchi.members["Paolo"];
    if (!giulia || !paolo) throw new Error("Nest di prova");
    const moved = await giulia.client.rpc("update_event_occurrence", {
      p_event_id: id,
      p_day: SECOND,
      p_title: NUOTO,
      p_starts_at: instant(movedDay, "17:00").toISOString(),
      p_ends_at: instant(movedDay, "18:30").toISOString(),
      p_location: "Piscina comunale",
      p_escort_member_id: paolo,
      p_notes: null,
    });
    expect(moved.error).toBeNull();

    await recordDeleteCalls(page);
    await bianchi.signIn(page, baseURL, "Giulia");
    await page.goto(detailPath(id, movedDay));
    await page.getByRole("button", { name: "Elimina l'impegno" }).click();
    await buttonOf(
      confirmDialog(page),
      `Solo ${weekdayName(movedDay)} ${dayNumber(movedDay)}`,
    ).click();
    await expect(toastOf(page, /Eliminato/)).toBeVisible();
    // While it waits the Calendar already leaves it out, on the day it is on.
    await expect(weekLinks(page, NUOTO)).toHaveCount(0);

    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    await expect.poll(() => stillThere(bianchi, id, SECOND)).toBe(0);
    expect(await deleteCalls(page)).toEqual([{ keepalive: true }]);
    expect(await stillThere(bianchi, id, FIRST)).toBe(1);
    expect(await stillThere(bianchi, id, THIRD)).toBe(1);
  });
});

test.describe("CA-43 e CA-44", () => {
  test("CA-43: con Tab si arriva ad «Annulla» del messaggio, Invio riporta l'impegno; il messaggio è role=status", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await confirmDeletion(page, baseURL, bianchi, id, SECOND, soloSecond);
    const toast = toastOf(page, /Eliminato/);
    // Since #1202 the role is on the region around the toast, always there.
    await expect(
      page.locator('.zona-toast[role="status"]').getByTestId("toast"),
    ).toContainText("Eliminato");
    const undo = toast.getByRole("button", { name: "Annulla", exact: true });
    await expect(undo).toBeVisible();
    await expect(weekLinks(page, NUOTO)).toHaveCount(0);

    // Only the keyboard: Tab until the focus is on «Annulla». While the focus
    // is inside the message its countdown is stopped.
    let reached = false;
    for (let step = 0; step < 120 && !reached; step++) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate(() => {
        const active = document.activeElement;
        return (
          active?.tagName === "BUTTON" &&
          active.textContent?.trim() === "Annulla" &&
          active.closest('[role="status"]') !== null
        );
      });
    }
    expect(reached).toBe(true);
    await expect(undo).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(toast).toBeHidden();
    await expect(weekLinks(page, NUOTO)).toHaveCount(1);
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
  });

  test("CA-44: a 1280 px la barra laterale si vede e il contenuto sta nella colonna centrata", async ({
    page,
    baseURL,
    bianchi,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "Il criterio è a 1280 px: gira solo nel progetto desktop",
    );
    const id = await createNuoto(bianchi);
    await bianchi.signIn(page, baseURL, "Giulia");
    await page.goto(detailPath(id, SECOND));
    await expect(
      page.getByRole("heading", { level: 1, name: NUOTO }),
    ).toBeVisible();
    expect(page.viewportSize()?.width).toBe(1280);

    const sidebar = page.getByTestId("barra-laterale");
    await expect(sidebar).toBeVisible();
    const side = (await sidebar.boundingBox())!;
    expect(side.width).toBeGreaterThan(0);
    expect(side.x).toBeLessThanOrEqual(1);

    const main = (await page.getByRole("main").boundingBox())!;
    // The column of F5: at most 1200 px wide, centred in what the sidebar leaves.
    expect(main.width).toBeLessThanOrEqual(1200);
    expect(main.x).toBeGreaterThanOrEqual(side.x + side.width - 1);
    const left = main.x - (side.x + side.width);
    const right = 1280 - (main.x + main.width);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);

    // The content is inside that column, not stretched beyond it.
    const title = (await page
      .getByRole("heading", { level: 1, name: NUOTO })
      .boundingBox())!;
    expect(title.x).toBeGreaterThanOrEqual(main.x - 1);
    expect(title.x + title.width).toBeLessThanOrEqual(main.x + main.width + 1);
    const rows = (await page.getByTestId("impegno-dettaglio").boundingBox())!;
    expect(rows.x).toBeGreaterThanOrEqual(main.x - 1);
    expect(rows.x + rows.width).toBeLessThanOrEqual(main.x + main.width + 1);
  });
});
