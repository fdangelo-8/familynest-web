import type { Page, Request, Response } from "@playwright/test";
import {
  buildNest,
  capitalise,
  D_ANGELO,
  dayNumber,
  monthName,
  weekdayName,
} from "../fixtures/casa";
import { pointsOutsideTouchArea } from "../fixtures/area-tocco";
import {
  at,
  closeStarterList,
  d,
  ev,
  expect,
  expectAccessible,
  mondayOf,
  open,
  sec,
  T,
  test,
  TOAST_MS,
  type CasaNest,
} from "../fixtures/oggi";
import { statusMessages } from "../fixtures/status";

// Criteria of #1024 (Oggi: the panel of an event) that `oggi-pannello.spec.ts`
// does not cover, or covers only in part. CA-27 is now CA-20 – CA-24 of #1072:
// the «Occupato» of another adult has its own view. The clock is stopped on
// Tuesday 15:52 (Rome). Every test sets its own window: they run once, in the
// desktop project.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "le finestre sono nei test");
});

const GONE = "Questo impegno non c'è più";
const GONE_TEXT = "Forse l'ha eliminato chi l'aveva creato.";

const panel = (page: Page) => page.getByTestId("impegno-pannello");
const title = (page: Page) => panel(page).getByRole("heading", { level: 2 });
const row = (page: Page, name: string) =>
  page.locator("#contenuto a.riga-impegno").filter({ hasText: name });
const path = (page: Page) => {
  const url = new URL(page.url());
  return url.pathname + url.search;
};
const address = (id: string, day = T) =>
  `/oggi?impegno=${id}&giorno-impegno=${day}`;
const historyLength = (page: Page) =>
  page.evaluate(() => window.history.length);
/** Position in the history: `history.length` does not shrink with «back». */
const historyIndex = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { navigation: { currentEntry: { index: number } } })
        .navigation.currentEntry.index,
  );
const widthOf = async (page: Page, selector: string) =>
  (await page.locator(selector).first().boundingBox())?.width ?? 0;
const sidebarWidth = (page: Page) =>
  widthOf(page, '[data-testid="barra-laterale"]');

/** The events of #534 §11 used by the criteria. «Nuoto» has both rides. */
async function seed(casa: CasaNest, recurrence: "none" | "weekly" = "none") {
  const gym = await ev(casa, "Marco", {
    title: "Palestra",
    from: "13:00",
    to: "14:00",
  });
  const marco = casa.users["Marco"]!;
  const { data: swim, error } = await marco.client.rpc("create_event", {
    p_title: "Nuoto Sofia",
    p_starts_at: at(T, "18:00").toISOString(),
    p_ends_at: at(T, "19:00").toISOString(),
    p_visibility: "household",
    p_member_ids: [casa.members["Sofia"]!],
    p_location: "Piscina comunale",
    p_escort_member_id: casa.members["Laura"]!,
    p_pickup_member_id: casa.members["Marco"]!,
    p_recurrence: recurrence,
    // T is a Tuesday (ISO day 2).
    p_recurrence_weekdays: recurrence === "weekly" ? [2] : null,
    p_recurrence_until: null,
    p_notes: null,
  });
  if (error || typeof swim !== "string") throw new Error("Nuoto non creato");
  const school = await ev(casa, "Marco", {
    title: "Scuola",
    day: d(1),
    from: "08:00",
    to: "13:00",
  });
  return { gym, swim, school };
}

/** Casa D'Angelo where Laura has her own login too. */
async function withLaura(run: (casa: CasaNest) => Promise<void>) {
  const { nest, cleanup } = await buildNest(
    "Casa D'Angelo",
    D_ANGELO.map((m) => (m.name === "Laura" ? { ...m, account: true } : m)),
  );
  try {
    await closeStarterList(nest, "Marco");
    await run(nest);
  } finally {
    await cleanup();
  }
}

/** Documents, fetch and xhr the page receives, as text. */
function watchAnswers(page: Page) {
  const urls: string[] = [];
  const pending: Promise<string>[] = [];
  page.on("response", (response: Response) => {
    const type = response.request().resourceType();
    if (!["document", "fetch", "xhr"].includes(type)) return;
    urls.push(response.url());
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A prefetch left behind can keep `text()` waiting for ever.
    const giveUp = new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve(""), 5000);
    });
    pending.push(
      Promise.race([response.text().catch(() => ""), giveUp]).finally(() =>
        clearTimeout(timer),
      ),
    );
  });
  return {
    urls,
    bodies: async () => (await Promise.all(pending)).join("\n"),
  };
}

async function expectAbsent(
  page: Page,
  answers: ReturnType<typeof watchAnswers>,
  url: string,
  texts: string[],
) {
  const dom = await page.content();
  const html = await (await page.request.get(url)).text();
  const network = await answers.bodies();
  // Positive control: the reading of the panel is among the answers.
  expect(answers.urls.join("\n")).toContain("get_event_occurrence");
  for (const text of texts) {
    expect(dom, `DOM: ${text}`).not.toContain(text);
    expect(html, `HTML del server: ${text}`).not.toContain(text);
    expect(network, `risposte di rete: ${text}`).not.toContain(text);
  }
}

async function expectGone(page: Page) {
  await expect(panel(page)).toContainText(GONE);
  await expect(panel(page)).toContainText(GONE_TEXT);
}

test.describe("computer", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("CA-1 e CA-14: il pannello ha chi porta e chi riprende, il piede nell'ordine e il titolo della scheda non dice «Nuoto»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    const documentTitle = await page.title();
    await row(page, "Nuoto Sofia").click();
    await expect(title(page)).toHaveText("Nuoto Sofia");
    await expect(panel(page).getByTestId("impegno-riga-porta")).toContainText(
      "Laura",
    );
    await expect(
      panel(page).getByTestId("impegno-riga-riprende"),
    ).toContainText("Marco");
    await expect(panel(page).getByTestId("impegno-riga-dove")).toContainText(
      "Piscina comunale",
    );
    await expect(panel(page).locator("h1")).toHaveCount(0);
    await expect(panel(page).getByText("Elimina l'impegno")).toHaveCount(0);
    await expect(panel(page).locator("footer").getByRole("button")).toHaveText([
      "Elimina",
      "Modifica",
      "Fatto",
    ]);
    expect(await page.title()).toBe(documentTitle);
    expect(documentTitle).not.toContain("Nuoto");
  });

  test("CA-6 (e #1072 CA-22): «Laura ha un impegno» non apre il pannello e «Liberi insieme» porta alla settimana", async ({
    page,
    baseURL,
  }) => {
    await withLaura(async (casa) => {
      await ev(casa, "Laura", {
        title: "Appuntamento in banca",
        from: "16:00",
        to: "17:00",
        visibility: "busy",
      });
      await open(page, baseURL, casa, "Marco", { lens: "nest" });
      const busyRow = page.getByRole("group", {
        name: "Laura ha un impegno, dalle 16:00 alle 17:00",
      });
      await expect(busyRow).toBeVisible();
      await expect(busyRow.locator("a, button, [tabindex]")).toHaveCount(0);
      for (const role of ["link", "button"] as const) {
        await expect(
          page.getByRole(role, { name: /Laura ha un impegno/ }),
        ).toHaveCount(0);
      }
      await page.clock.resume();
      await busyRow.click();
      await expect(panel(page)).toHaveCount(0);
      expect(path(page)).toBe("/oggi");

      await sec(page, "La giornata")
        .getByRole("link", { name: /Liberi insieme/ })
        .click();
      await expect(page).toHaveURL(
        new RegExp(`/calendario\\?settimana=${mondayOf(T)}$`),
        { timeout: 20_000 },
      );
      await expect(panel(page)).toHaveCount(0);
    });
  });

  test("CA-4: a 1024 il pannello di 380 non copre «La giornata» e la pagina non scorre in orizzontale", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await page.setViewportSize({ width: 1024, height: 768 });
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await row(page, "Nuoto Sofia").click();
    await expect(title(page)).toHaveText("Nuoto Sofia");
    await expect
      .poll(() => widthOf(page, ".guscio__pannello"))
      .toBeCloseTo(380, 0);
    await expect
      .poll(async () => {
        const main = (await page.locator("#contenuto").boundingBox())!;
        const side = (await page.locator(".guscio__pannello").boundingBox())!;
        return main.x + main.width - side.x;
      })
      .toBeLessThanOrEqual(0.5);
    await expect
      .poll(() =>
        row(page, "Palestra").evaluate((node) => {
          node.scrollIntoView({ block: "center" });
          const box = node.getBoundingClientRect();
          const hit = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2,
          );
          return !!hit && node.contains(hit);
        }),
      )
      .toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(1024);
  });

  test("CA-5 (1280 × 560): con la forma del telefono il clic porta alla pagina dell'impegno", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { swim } = await seed(casa);
    await page.setViewportSize({ width: 1280, height: 560 });
    await open(page, baseURL, casa, "Marco", { lens: "nest", pause: false });
    await row(page, "Nuoto Sofia").click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Nuoto Sofia" }),
    ).toBeVisible({ timeout: 20_000 });
    expect(path(page)).toBe(`/impegni/${swim}?giorno=${T}`);
    await expect(panel(page)).toHaveCount(0);
  });

  test("CA-7: aprire il pannello non naviga, non rilegge Oggi e non rimonta «La giornata»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { swim } = await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    const before = await historyLength(page);
    const day = await sec(page, "La giornata").elementHandle();
    // Any skeleton of the page, even for one frame.
    await page.evaluate(() => {
      const seen = window as unknown as { skeletons: number };
      seen.skeletons = 0;
      new MutationObserver(() => {
        if (document.querySelector('#contenuto [aria-busy="true"]')) {
          seen.skeletons += 1;
        }
      }).observe(document.getElementById("contenuto")!, {
        subtree: true,
        childList: true,
        attributes: true,
      });
    });
    const asked: string[] = [];
    // The reads of `readOggi` that the detail of an event does not do, the
    // documents and the navigations of the server (`_rsc`, not the prefetches
    // of the links).
    const readsOfOggi =
      /\/rest\/v1\/(rpc\/list_calendar_events|rpc\/get_today_layout|todos|shopping_items|deadlines|invitations)\b/;
    page.on("request", (request: Request) => {
      const url = request.url();
      const navigation =
        url.includes("_rsc=") && !request.headers()["next-router-prefetch"];
      if (
        request.resourceType() === "document" ||
        navigation ||
        readsOfOggi.test(url)
      ) {
        asked.push(url);
      }
    });

    await row(page, "Nuoto Sofia").click();
    await expect(panel(page).getByTestId("impegno-riga-dove")).toBeVisible();
    expect(path(page)).toBe(address(swim));
    expect(await historyLength(page)).toBe(before + 1);
    expect(asked, "richieste di Oggi, documenti o _rsc").toEqual([]);
    expect(
      await page.evaluate(
        () => (window as unknown as { skeletons: number }).skeletons,
      ),
    ).toBe(0);
    expect(await day!.evaluate((node) => node.isConnected)).toBe(true);
  });

  for (const way of ["Esc", "Chiudi", "Fatto"] as const) {
    test(`CA-8 (${way}): si chiude, torna indietro di un passo, il fuoco va sulla riga e la barra torna larga`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await seed(casa);
      await open(page, baseURL, casa, "Marco", { lens: "nest" });
      const before = await historyIndex(page);
      await row(page, "Nuoto Sofia").click();
      await expect(title(page)).toHaveText("Nuoto Sofia");
      await expect.poll(() => sidebarWidth(page)).toBeCloseTo(72, 0);
      expect(await historyIndex(page)).toBe(before + 1);
      if (way === "Esc") await page.keyboard.press("Escape");
      else {
        await panel(page)
          .getByRole("button", { name: way, exact: true })
          .click();
      }
      await expect(panel(page)).toHaveCount(0);
      expect(path(page)).toBe("/oggi");
      expect(await historyIndex(page)).toBe(before);
      await expect(row(page, "Nuoto Sofia")).toBeFocused();
      await expect(row(page, "Nuoto Sofia")).not.toHaveAttribute(
        "aria-current",
      );
      await expect.poll(() => sidebarWidth(page)).toBeCloseTo(248, 0);
    });
  }

  test("CA-10: passare a un'altra riga non allunga la cronologia e un solo «Indietro» chiude", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { gym } = await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await row(page, "Nuoto Sofia").click();
    await expect(title(page)).toHaveText("Nuoto Sofia");
    const length = await historyLength(page);
    await row(page, "Palestra").click();
    await expect(title(page)).toHaveText("Palestra");
    expect(path(page)).toBe(address(gym));
    expect(await historyLength(page)).toBe(length);
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
    expect(path(page)).toBe("/oggi");
    await expect(sec(page, "La giornata")).toContainText("Palestra");
  });

  test("CA-15: con la tastiera il pannello arriva con Tab solo dopo l'ultimo comando del contenuto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await row(page, "Nuoto Sofia").focus();
    await page.keyboard.press("Enter");
    await expect(panel(page).getByTestId("impegno-riga-dove")).toBeVisible();
    await expect(row(page, "Nuoto Sofia")).toBeFocused();

    // Every control of the content after the row, numbered in document order.
    const total = await page.evaluate(() => {
      const from = document.activeElement!;
      const controls = [
        ...document.querySelectorAll<HTMLElement>(
          '#contenuto :is(a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]))',
        ),
      ].filter(
        (node) =>
          node.getClientRects().length > 0 &&
          getComputedStyle(node).visibility !== "hidden" &&
          !node.matches(":disabled") &&
          node.tabIndex >= 0 &&
          from.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
      controls.forEach((node, i) => (node.dataset.tabProbe = String(i)));
      return controls.length;
    });
    expect(total).toBeGreaterThan(0);

    const visited = new Set<string>();
    let inPanel = false;
    for (let i = 0; i < total + 20 && !inPanel; i++) {
      await page.keyboard.press("Tab");
      const where = await page.evaluate(() => ({
        probe: (document.activeElement as HTMLElement).dataset.tabProbe,
        panel: !!document.activeElement!.closest(".pannello"),
      }));
      if (where.probe !== undefined) visited.add(where.probe);
      inPanel = where.panel;
    }
    expect(inPanel, "Tab arriva nel pannello").toBe(true);
    expect(visited.size, "comandi del contenuto visitati prima").toBe(total);
  });

  test("CA-18: ↓ in un campo della modifica lascia il pannello su Nuoto e «?» elenca le frecce di Oggi", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { swim } = await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest", pause: false });
    await row(page, "Nuoto Sofia").click();
    await panel(page).getByRole("button", { name: "Modifica" }).click();
    const sheet = page.getByRole("dialog", { name: "Modifica l'impegno" });
    // Nuoto has «Scuola» after it and «Palestra» before: both arrows could move.
    for (const key of ["ArrowDown", "ArrowUp"]) {
      await sheet.getByLabel("Titolo").focus();
      await page.keyboard.press(key);
      await expect(title(page)).toHaveText("Nuoto Sofia");
      expect(path(page)).toBe(address(swim));
    }
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);

    await panel(page).getByRole("button", { name: "Chiudi" }).focus();
    await page.keyboard.press("?");
    const help = page.getByRole("dialog", { name: "Scorciatoie da tastiera" });
    await expect(
      help
        .getByRole("listitem")
        .filter({ hasText: "Oggi: impegno precedente" }),
    ).toContainText("↑");
    await expect(
      help
        .getByRole("listitem")
        .filter({ hasText: "Oggi: impegno successivo" }),
    ).toContainText("↓");
  });

  test("CA-19: dopo «Salva» la riga cambia entro 2 s senza ricaricare la pagina", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await page.evaluate(() => {
      (window as unknown as { sameDocument: boolean }).sameDocument = true;
    });
    await row(page, "Nuoto Sofia").click();
    await panel(page).getByRole("button", { name: "Modifica" }).click();
    const sheet = page.getByRole("dialog", { name: "Modifica l'impegno" });
    await sheet.getByLabel("Titolo").fill("Nuoto di Sofia");
    await sheet.getByRole("button", { name: "Salva" }).click();
    await expect(
      statusMessages(page).filter({ hasText: "Modifiche salvate" }),
    ).toBeVisible();
    await expect(
      sec(page, "La giornata").getByRole("link", { name: /Nuoto di Sofia/ }),
    ).toBeVisible({ timeout: 2000 });
    await expect(title(page)).toHaveText("Nuoto di Sofia");
    expect(
      await page.evaluate(
        () => (window as unknown as { sameDocument?: boolean }).sameDocument,
      ),
    ).toBe(true);
  });

  test("CA-20: dopo «Elimina» il fuoco è visibile, con «Annulla» non parte nessuna cancellazione", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { gym } = await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    const deletions: string[] = [];
    page.on("request", (request: Request) => {
      if (
        request.method() === "DELETE" ||
        (request.method() === "POST" &&
          request.url().includes("delete_event_occurrence"))
      ) {
        deletions.push(request.url());
      }
    });
    const remove = async () => {
      await row(page, "Palestra").click();
      await expect(title(page)).toHaveText("Palestra");
      await panel(page).getByRole("button", { name: "Elimina" }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Elimina", exact: true })
        .click();
      await expect(panel(page)).toHaveCount(0);
    };

    await remove();
    expect(path(page)).toBe("/oggi");
    await expect(row(page, "Palestra")).toHaveCount(0);
    const message = statusMessages(page).filter({
      hasText: "Eliminato: Palestra.",
    });
    await expect(message).toBeVisible();
    await expect(page.locator(":focus")).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
      "BODY",
    );
    await page.getByRole("button", { name: "Annulla" }).click();
    await expect(row(page, "Palestra")).toBeVisible();
    // Past the time of the message: nothing was left waiting.
    await page.mouse.move(0, 0);
    await page.clock.runFor(TOAST_MS * 2);
    expect(deletions).toEqual([]);
    const { data } = await casa.users["Marco"]!.client.rpc(
      "get_event_occurrence",
      { p_event_id: gym, p_day: T },
    );
    expect(data).toHaveLength(1);

    // Positive control: without «Annulla» the deletion does leave.
    await remove();
    await expect(message).toBeVisible();
    await page.mouse.move(0, 0);
    await page.clock.runFor(TOAST_MS * 2);
    await expect.poll(() => deletions.length).toBe(1);
  });

  // The «Nuoto» of the criteria does not repeat; the weekly one tells a fault
  // of the panel from a fault of the saving.
  for (const kind of [
    { recurrence: "none", label: "non si ripete" },
    { recurrence: "weekly", label: "si ripete ogni settimana" },
  ] as const) {
    test(`CA-21 (${kind.label}): «Cambia chi lo porta» salva e il pannello resta su Nuoto`, async ({
      page,
      baseURL,
      casa,
    }) => {
      const { swim } = await seed(casa, kind.recurrence);
      await open(page, baseURL, casa, "Marco", { lens: "nest" });
      // A weekly «Nuoto» is in the page again next week: today's comes first.
      await row(page, "Nuoto Sofia").first().click();
      const carry = panel(page).getByTestId("impegno-riga-porta");
      await expect(carry).toContainText("Laura");
      const length = await historyLength(page);
      await panel(page)
        .getByRole("button", { name: "Cambia chi lo porta" })
        .click();
      const sheet = page.getByRole("dialog", {
        name: "Chi porta e chi riprende",
      });
      await sheet
        .getByRole("group", { name: "Lo porta" })
        .getByRole("button", { name: /Marco/ })
        .click();
      await sheet.getByRole("button", { name: "Fatto" }).click();
      await expect(
        statusMessages(page).filter({ hasText: "Modifiche salvate" }),
      ).toBeVisible();
      await page.clock.runFor(1000);
      await expect(sheet).toHaveCount(0);
      await expect(title(page)).toHaveText("Nuoto Sofia");
      await expect(carry).toContainText("Marco");
      await expect(carry).not.toContainText("Laura");
      expect(path(page)).toBe(address(swim));
      expect(await historyLength(page)).toBe(length);
      // Saved, not only drawn.
      const { data } = await casa.users["Marco"]!.client.rpc(
        "get_event_occurrence",
        { p_event_id: swim, p_day: T },
      );
      expect(data?.[0]?.escort_member_id).toBe(casa.members["Marco"]);
    });
  }

  test("CA-24: senza rete il clic apre il pannello con «Riprova» e «La giornata» resta", async ({
    page,
    context,
    baseURL,
    casa,
  }) => {
    const { swim } = await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await page.clock.resume();
    try {
      await context.setOffline(true);
      await row(page, "Nuoto Sofia").click();
      const retry = panel(page).getByRole("button", { name: "Riprova" });
      await expect(retry).toBeVisible({ timeout: 20_000 });
      expect(path(page)).toBe(address(swim));
      await expect(sec(page, "La giornata")).toBeVisible();
      await expect(sec(page, "La giornata")).toContainText("Nuoto Sofia");

      await context.setOffline(false);
      await retry.click();
      await expect(panel(page).getByTestId("impegno-riga-dove")).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await context.setOffline(false);
    }
  });

  test("CA-25: su una giornata vuota un impegno che non c'è lo dice e Esc torna a /oggi", async ({
    page,
    baseURL,
    casa,
  }) => {
    await open(page, baseURL, casa, "Marco", {
      lens: "nest",
      path: address("00000000-0000-4000-8000-000000000000"),
    });
    await expectGone(page);
    await expect(title(page)).toHaveText("Impegno");
    await expect(page.locator("#contenuto")).toContainText(
      "Oggi è una giornata libera",
    );
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    expect(path(page)).toBe("/oggi");
  });

  test("CA-26: Paolo, di un altro Nest, apre l'indirizzo di Nuoto e non riceve niente", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    const { swim } = await seed(casa);
    const answers = watchAnswers(page);
    await open(page, baseURL, bianchi, "Paolo", {
      lens: "nest",
      path: address(swim),
    });
    await expectGone(page);
    await expectAbsent(page, answers, address(swim), [
      "Nuoto",
      "Piscina comunale",
      "Sofia",
    ]);
  });

  test("CA-26: Marco apre l'indirizzo di «Riunione condominio» dell'altro Nest e non riceve niente", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    const other = await ev(bianchi, "Giulia", {
      title: "Riunione condominio",
      from: "18:00",
      to: "19:00",
    });
    const answers = watchAnswers(page);
    await open(page, baseURL, casa, "Marco", {
      lens: "nest",
      path: address(other),
    });
    await expectGone(page);
    await expectAbsent(page, answers, address(other), ["Riunione condominio"]);
  });

  /** «Appuntamento in banca», 15:00–16:00 today, busy, of Laura. */
  const bank = (casa: CasaNest) =>
    ev(casa, "Laura", {
      title: "Appuntamento in banca",
      from: "15:00",
      to: "16:00",
      visibility: "busy",
    });

  test("#1072 CA-20 e CA-21: l'indirizzo del pannello mostra «Occupato · Laura», con solo «Fatto»; un `private` «non c'è più»", async ({
    page,
    baseURL,
  }) => {
    await withLaura(async (casa) => {
      const id = await bank(casa);
      const interview = await ev(casa, "Laura", {
        title: "Colloquio di lavoro",
        from: "17:00",
        to: "18:00",
        visibility: "private",
      });
      const secrets = ["Appuntamento in banca", "Colloquio di lavoro"];
      const answers = watchAnswers(page);
      await open(page, baseURL, casa, "Marco", {
        lens: "nest",
        path: address(id),
      });
      await expect(title(page)).toHaveText("Occupato · Laura");
      await expect(panel(page)).toContainText(
        `Oggi, ${weekdayName(T)} ${dayNumber(T)} ${monthName(T)}`,
      );
      await expect(panel(page).locator(".impegno-occupato__testo")).toHaveText(
        `${capitalise(weekdayName(T))} ${dayNumber(T)}, dalle 15:00 alle 16:00. Laura ha scelto di non mostrare che cos'è: tu vedi solo che in quell'ora non c'è.`,
      );
      await expect(panel(page).locator(".impegno-occupato__nota")).toHaveText(
        "Se ti serve proprio quell'ora, chiediglielo: da qui non si può spostare né aprire.",
      );
      await expect(
        panel(page).locator("footer").getByRole("button"),
      ).toHaveText(["Fatto"]);
      await expect(panel(page).locator("h1")).toHaveCount(0);
      await expect(
        panel(page).getByRole("button", { name: /Modifica|Elimina/ }),
      ).toHaveCount(0);
      // Oggi is there beside the panel.
      await expect(page.locator("#contenuto h1").first()).toBeVisible();
      await expect(page.locator("#contenuto [aria-current]")).toHaveCount(0);
      await expectAbsent(page, answers, address(id), secrets);

      await page.clock.resume();
      await panel(page).getByRole("button", { name: "Fatto" }).click();
      await expect(panel(page)).toHaveCount(0);
      expect(path(page)).toBe("/oggi");
      await expect(page.locator("#contenuto")).toBeFocused();

      await page.goto(address(id));
      await expect(title(page)).toHaveText("Occupato · Laura", {
        timeout: 20_000,
      });
      await page.keyboard.press("Escape");
      await expect(panel(page)).toHaveCount(0);
      expect(path(page)).toBe("/oggi");

      await page.goto(address(interview));
      await expectGone(page);
      await expect(title(page)).toHaveText("Impegno");
      await expectAbsent(page, answers, address(interview), secrets);
    });
  });

  test("#1072 CA-23: con la forma del telefono l'indirizzo passa a quello dell'impegno, «Occupato · Laura»", async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await withLaura(async (casa) => {
      const id = await bank(casa);
      await casa.signIn(page, baseURL, "Marco");
      await page.goto(address(id));
      await expect(page).toHaveURL(
        new RegExp(`/impegni/${id}\\?giorno=${T}$`),
        { timeout: 20_000 },
      );
      await expect(
        page.getByRole("heading", { level: 1, name: "Occupato · Laura" }),
      ).toBeVisible({ timeout: 20_000 });
    });
  });

  test("#1072 CA-24: da un altro Nest il pannello dice «non c'è più», senza «Laura»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await withLaura(async (casa) => {
      const id = await bank(casa);
      const answers = watchAnswers(page);
      await open(page, baseURL, bianchi, "Paolo", {
        lens: "nest",
        path: address(id),
      });
      await expectGone(page);
      await expectAbsent(page, answers, address(id), [
        "Laura",
        "Appuntamento in banca",
      ]);
    });
  });

  test("CA-28: la pagina di A3 a 1280 ha il suo h1 ed «Elimina l'impegno», senza pannello", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { swim } = await seed(casa);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(`/impegni/${swim}?giorno=${T}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Nuoto Sofia" }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("impegno-elimina")).toHaveText(
      "Elimina l'impegno",
    );
    await expect(panel(page)).toHaveCount(0);
  });

  for (const size of [
    { width: 1024, height: 768 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`CA-29: nessuna violazione con il pannello aperto a ${size.width}, tema ${scheme === "dark" ? "scuro" : "chiaro"}`, async ({
        page,
        baseURL,
        casa,
      }) => {
        await seed(casa);
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, baseURL, casa, "Marco", { lens: "nest" });
        await row(page, "Nuoto Sofia").click();
        await expect(
          panel(page).getByTestId("impegno-riga-dove"),
        ).toBeVisible();
        await expectAccessible(page, `pannello a ${size.width}, ${scheme}`);
      });
    }
  }

  test("CA-29: a 1024 con il dito «Chiudi», «Elimina», «Modifica» e «Fatto» hanno 44 × 44 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await page.setViewportSize({ width: 1024, height: 768 });
    await open(page, baseURL, casa, "Marco", { lens: "nest", pause: false });
    await row(page, "Nuoto Sofia").click();
    await expect(panel(page).getByTestId("impegno-riga-dove")).toBeVisible();
    // The panel slides in: measure once it has arrived.
    await expect
      .poll(async () => {
        const box = (await page.locator(".guscio__pannello").boundingBox())!;
        return box.x + box.width;
      })
      .toBeLessThanOrEqual(1024.5);
    // What the shell writes after a touch.
    await page.evaluate(() => {
      document.documentElement.dataset.gesto = "tocco";
    });
    for (const name of ["Chiudi", "Elimina", "Modifica", "Fatto"]) {
      const control = panel(page).getByRole("button", { name, exact: true });
      await expect
        .poll(() => pointsOutsideTouchArea(control), { message: name })
        .toEqual([]);
    }
  });
});
