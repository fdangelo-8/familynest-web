import type { Browser, Page } from "@playwright/test";
import { buildNest } from "../fixtures/casa";
import {
  createEvent,
  day,
  dayArea,
  dayPath,
  desktopOnly,
  expect,
  grid,
  lanes,
  main,
  openComputer,
  panel,
  panelTitle,
  test,
  WEEK_PATH,
} from "../fixtures/calendario-computer";
import {
  GOOGLE,
  at,
  linkInBackground,
  needsFake,
  watchBodies,
  withEvents,
  withLinkerRita,
  type RitaLinker,
} from "../fixtures/calendari-collegati";
import { romeDay, romeInstant } from "../fixtures/casa";
import { LENS_KEY } from "../fixtures/giorno";
import { mondayOf } from "../fixtures/oggi";

// A4c (#671) [PRIVACY], from 900 px: the computer day and the lanes with an
// event of a linked calendar (#34, CA-24 and CA-26, which
// `calendari-collegati-isolamento` proves only in the phone shape), with CA-34
// and CA-53. Every check reads the DOM and the answers of the network.

desktopOnly();

const VISITA = "Visita in banca";
const VIA = "Via Roma 1";

// TEMPORARY (#1338): a test clock that starts 2 seconds before last midnight.
let shift = 0;
const startBeforeMidnight = () => {
  shift = romeInstant(romeDay(), 0, 0).getTime() - 2_000 - Date.now();
};
const today = () => romeDay(new Date(Date.now() + shift));

/** Documents, fetch and xhr the page receives, and its HTML. */
function watch(page: Page) {
  const bodies = watchBodies(page);
  const html: string[] = [];
  return {
    collect: async () => {
      html.push(await page.content());
    },
    everything: async () => {
      html.push(await page.content());
      return [...html, ...(await bodies.texts())].join("\n");
    },
  };
}

function expectNone(text: string, forbidden: string[]) {
  for (const word of forbidden) {
    expect(text, `«${word}» non deve arrivare al browser`).not.toContain(word);
  }
}

/**
 * Ilaria links the fake Google, with one event on `visitDay`, 10:00–11:00.
 * A test reads `today()` once and passes that day everywhere: read again after
 * midnight, it would open the day after the one of the event (#1338).
 */
async function link(
  browser: Browser,
  u: RitaLinker,
  visibility: "busy" | "household",
  visitDay: string,
) {
  const visit = {
    id: "visita",
    title: VISITA,
    location: VIA,
    startsAt: at(visitDay, 10),
    endsAt: at(visitDay, 11),
  };
  await u.prepare(withEvents(GOOGLE, { personale: [visit] }));
  await linkInBackground(browser, u, "google");
  if (visibility === "household") {
    await u.setCalendar("Personale", { visibility });
    // Events already read keep the old choice: read them again.
    await u.provide(GOOGLE, "personale", [visit]);
  }
  await u.fake.sync(u.user.id);
  await u.waitForEvents(VISITA, 1);
  await expect
    .poll(async () => (await u.events(VISITA))[0]?.visibility)
    .toBe(visibility);
}

/** Rita on the computer, lens «Nest», at the real time. */
async function asRita(page: Page, baseURL: string | undefined, u: RitaLinker) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(
    (key) => window.sessionStorage.setItem(key, "nest"),
    LENS_KEY,
  );
  await u.rita.signInContext(page.context(), baseURL as string);
}

async function goTo(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByTestId("intervallo")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/** Column of the lanes (Monday first) that holds the day. */
const columnOf = (key: string) =>
  (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;

test.describe("calendari collegati da computer", () => {
  test("A4c CA-21 e CA-48, #34 CA-24: «Occupato» nel giorno, nelle corsie e nel pannello non porta titolo, luogo, «Personale» né mail", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    test.setTimeout(150_000);
    startBeforeMidnight();
    await withLinkerRita(baseURL, async (u) => {
      const visitDay = today();
      await link(browser, u, "busy", visitDay);
      const [row] = await u.events(VISITA);
      await asRita(page, baseURL, u);
      const seen = watch(page);
      const secrets = [VISITA, VIA, "Personale", GOOGLE.email];

      await goTo(page, `/calendario/giorno?giorno=${visitDay}`);
      const block = dayArea(page).locator(".blocco-orario--neutro");
      await expect(block).toHaveCount(1);
      await expect(block).toContainText("Occupato");
      await expect(block).toContainText("10:00–11:00");
      await expect(block.locator("a, button, [tabindex]")).toHaveCount(0);
      await seen.collect();

      await goTo(page, `/calendario?settimana=${mondayOf(visitDay)}`);
      const card = lanes(page)
        .locator("tbody tr")
        .filter({ hasText: "Ilaria" })
        .locator("td")
        .nth(columnOf(visitDay))
        .locator(".corsie__scheda");
      await expect(card).toHaveCount(1);
      await expect(card).toContainText("Occupato");
      await expect(card.locator("a, button, [tabindex]")).toHaveCount(0);
      await seen.collect();

      // The address of the panel written by hand: the «occupato» view.
      await goTo(
        page,
        `/calendario?settimana=${mondayOf(visitDay)}&impegno=${row!.id}&giorno-impegno=${visitDay}`,
      );
      await expect(panelTitle(page)).toHaveText("Occupato · Ilaria");
      await expect(
        panel(page).locator("footer").getByRole("button"),
      ).toHaveText(["Fatto"]);
      await expect(panel(page)).not.toContainText("Google");

      const text = await seen.everything();
      // Positive control: the reading of the week is among the answers.
      expect(text).toContain("Ilaria");
      expectNone(text, secrets);
    });
  });

  test("#34 CA-26 da computer: con «Tutti» Rita vede titolo e luogo, senza l'etichetta «Google», «Personale» né la mail", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    test.setTimeout(150_000);
    startBeforeMidnight();
    await withLinkerRita(baseURL, async (u) => {
      const visitDay = today();
      await link(browser, u, "household", visitDay);
      await asRita(page, baseURL, u);
      const seen = watch(page);

      await goTo(page, `/calendario/giorno?giorno=${visitDay}`);
      const block = dayArea(page).getByRole("link", {
        name: /Visita in banca/,
      });
      await expect(block).toHaveCount(1);
      await expect(block).not.toContainText("Google");
      await expect(main(page)).not.toContainText("Google");
      await seen.collect();

      await goTo(page, `/calendario?settimana=${mondayOf(visitDay)}`);
      const card = lanes(page).getByRole("link", { name: /Visita in banca/ });
      await expect(card).toHaveCount(1);
      await expect(main(page)).not.toContainText("Google");
      await card.click();
      await expect(panelTitle(page)).toHaveText(VISITA);
      await expect(panel(page).getByTestId("impegno-riga-dove")).toContainText(
        VIA,
      );
      await expect(panel(page).getByTestId("impegno-riga-origine")).toHaveCount(
        0,
      );
      await expect(panel(page)).not.toContainText("Google");

      const text = await seen.everything();
      expect(text).toContain(VIA);
      expectNone(text, ["Personale", GOOGLE.email]);
    });
  });
});

test("A4c CA-34: Paolo del Nest B vede solo il suo, e a Marco non arrivano i titoli 6, 12 e 14", async ({
  page,
  baseURL,
  week,
}) => {
  const { nest, cleanup } = await buildNest("Casa Verdi", [
    { name: "Paolo", kind: "adult", color: "pomodoro", account: true },
  ]);
  try {
    await createEvent(nest, "Paolo", {
      title: "Riunione condominio",
      day: day(9),
      from: "20:00",
      to: "21:00",
    });
    const seen = watch(page);
    await openComputer(page, baseURL, nest, { who: "Paolo" });
    await expect(main(page)).toContainText("Riunione condominio");
    await expect(lanes(page).locator(".corsie__persona-nome")).toHaveText([
      "Paolo",
    ]);
    await seen.collect();
    await openComputer(page, baseURL, nest, {
      who: "Paolo",
      path: dayPath(9),
      lens: "io",
    });
    await expect(dayArea(page)).toContainText("Riunione condominio");
    await seen.collect();
    await openComputer(page, baseURL, nest, { who: "Paolo", path: WEEK_PATH });
    await page.getByTestId("manda-settimana").click();
    await expect(page.getByTestId("messaggio-testo")).toContainText(
      "La settimana di Casa Verdi",
    );
    const text = await seen.everything();
    expectNone(text, [
      "Marco",
      "Laura",
      "Sofia",
      "Casa Bianchi",
      "Spesa grande",
      "Riunione di progetto",
      week.nest.householdId,
      ...Object.values(week.nest.members),
      ...Object.values(week.ids),
    ]);
  } finally {
    await cleanup();
  }
});

test("A4c CA-34: a Marco le risposte di rete non portano i titoli 6, 12 e 14, in settimana, griglia e giorno", async ({
  page,
  baseURL,
  week,
}) => {
  const seen = watch(page);
  await openComputer(page, baseURL, week.nest);
  await expect(lanes(page)).toContainText("Toelettatura Biscotto");
  await seen.collect();
  await openComputer(page, baseURL, week.nest, { lens: "io" });
  await expect(grid(page)).toContainText("Riunione di progetto");
  await seen.collect();
  await openComputer(page, baseURL, week.nest, { path: dayPath(9) });
  await expect(dayArea(page)).toContainText("Occupato");
  const text = await seen.everything();
  expect(text).toContain("Pranzo con Chiara");
  expectNone(text, [
    "Appuntamento in banca",
    "Impegno di Laura",
    "Regalo per Marco",
  ]);
});

test("A4c CA-53: il pannello non mostra mai gli impegni di un altro Nest né i privati di un altro adulto", async ({
  page,
  baseURL,
  week,
}) => {
  const address = (id: string, n: number) =>
    `${WEEK_PATH}&impegno=${id}&giorno-impegno=${day(n)}`;
  const gone = "Questo impegno non c'è più";
  const { nest, cleanup } = await buildNest("Casa Verdi", [
    { name: "Paolo", kind: "adult", color: "pomodoro", account: true },
  ]);
  try {
    const foreign = await createEvent(nest, "Paolo", {
      title: "Riunione condominio",
      day: day(9),
      from: "20:00",
      to: "21:00",
    });
    const paolo = watch(page);
    await openComputer(page, baseURL, nest, {
      who: "Paolo",
      path: address(week.ids["Nuoto Sofia"]!, 9),
    });
    await expect(panel(page)).toContainText(gone);
    expectNone(await paolo.everything(), [
      "Nuoto Sofia",
      "Sofia",
      "Laura",
      "Marco",
    ]);

    await page.context().clearCookies();
    const marco = watch(page);
    for (const [id, n] of [
      [week.ids["Regalo per Marco"]!, 12],
      [foreign, 9],
    ] as const) {
      await openComputer(page, baseURL, week.nest, { path: address(id, n) });
      await expect(panel(page)).toContainText(gone);
      await marco.collect();
    }
    const text = await marco.everything();
    expect(text).toContain("Toelettatura Biscotto");
    expectNone(text, ["Regalo per Marco", "Riunione condominio"]);
  } finally {
    await cleanup();
  }
});
