import type { Page, Request } from "@playwright/test";
import {
  dayArea,
  dayPath,
  desktopOnly,
  expect,
  grid,
  h1,
  laneCards,
  main,
  NEXT_WEEK,
  openComputer,
  panel,
  panelTitle,
  pathOfPage,
  sidebar,
  test,
  WEEK,
  WEEK_PATH,
  widthOf,
  withNest,
  buildWeekNest,
  day,
} from "../fixtures/calendario-computer";

// A4c (#671), the panel of an event on the computer: CA-16 … CA-21, CA-42,
// CA-44, CA-48 … CA-54. Includes the journey «aggiungo, ritrovo, modifico,
// elimino» that `percorso-impegni` runs only in the phone shape.

desktopOnly();

const address = (id: string, n: number, base = WEEK_PATH) =>
  `${base}&impegno=${id}&giorno-impegno=${day(n)}`;
const historyLength = (page: Page) =>
  page.evaluate(() => window.history.length);
const swim = (page: Page) =>
  grid(page).getByRole("link", { name: /Riprendi · Nuoto Sofia/ });
const accountant = (page: Page) =>
  grid(page).getByRole("link", { name: /^17:00 Commercialista, / });
/**
 * Opens with the keyboard: the click on «Riprendi» is proved by CA-16 alone,
 * so that the other criteria are checked on their own.
 */
async function enter(page: Page) {
  await swim(page).focus();
  await page.keyboard.press("Enter");
}
const strip = (page: Page, name: RegExp) => page.getByRole("button", { name });
const currentBlocks = (page: Page) =>
  main(page).locator('[aria-current="true"][data-blocco]');

async function openOnSwim(
  page: Page,
  baseURL: string | undefined,
  nest: Parameters<typeof openComputer>[2],
  width = 1280,
  height = 800,
) {
  await openComputer(page, baseURL, nest, { lens: "io", width, height });
  await enter(page);
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
}

test("CA-16: il clic sul «Riprendi» di «Nuoto Sofia» apre il pannello", async ({
  page,
  baseURL,
  week,
}) => {
  await openComputer(page, baseURL, week.nest, { lens: "io" });
  // A click of the mouse, as the criterion says: nothing may cover the block.
  await swim(page).click();
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
});

test("CA-16: a 1280 il pannello si apre accanto alla griglia, che non passa dall'elenco di A4 e resta alle ore dov'era", async ({
  page,
  baseURL,
  week,
}) => {
  await openComputer(page, baseURL, week.nest, { lens: "io" });
  const area = page.getByRole("region", { name: "Le ore della settimana" });
  // Away from the hour of the opening: a grid drawn again would go back there.
  const before = await area.evaluate((node) => {
    const hours = node.querySelector<HTMLElement>(
      ".griglia-settimana__colonna",
    )!;
    node.scrollTop = (hours.offsetHeight / 24) * 13;
    return node.scrollTop;
  });
  const block = (await swim(page).elementHandle())!;
  // The list of A4 must not be drawn, not even while the sidebar narrows.
  await page.evaluate(() => {
    const flags = window as unknown as { listSeen: boolean };
    flags.listSeen = false;
    new MutationObserver(() => {
      if (document.querySelector(".settimana__giorni")) flags.listSeen = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await swim(page).click();
  await expect(panel(page).getByTestId("impegno-riga-quando")).toBeVisible();
  await expect.poll(() => widthOf(sidebar(page))).toBeLessThan(120);
  await expect(grid(page)).toBeVisible();
  expect
    .soft(
      await page.evaluate(
        () => (window as unknown as { listSeen: boolean }).listSeen,
      ),
      "l'elenco di A4 è comparso mentre si apriva il pannello",
    )
    .toBe(false);
  expect
    .soft(
      await block.evaluate((node) => node.isConnected),
      "il blocco cliccato è stato ridisegnato da capo",
    )
    .toBe(true);
  expect(
    Math.abs((await area.evaluate((node) => node.scrollTop)) - before),
  ).toBeLessThanOrEqual(1);
});

test("Giorno da computer: il «Riprendi» delle 18:30 in «Tu» si vede e si clicca", async ({
  page,
  baseURL,
  week,
}) => {
  await openComputer(page, baseURL, week.nest, { path: dayPath(9) });
  await dayArea(page)
    .getByTestId("colonna-Marco")
    .getByRole("link", { name: /Riprendi · Nuoto Sofia/ })
    .click();
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
});

test("CA-16: il pannello di 420, l'anello sul blocco, la barra a icone e il fine settimana a strisce", async ({
  page,
  baseURL,
  week,
}) => {
  await openOnSwim(page, baseURL, week.nest);
  await expect
    .poll(() => widthOf(page.locator(".guscio__pannello")))
    .toBeCloseTo(420, 0);
  await expect(panel(page)).toContainText("Oggi, mercoledì 9 giugno");
  const pickup = panel(page).getByTestId("impegno-riga-riprende");
  await expect(pickup).toContainText("Lo riprende");
  await expect(pickup).toContainText("Marco");
  await expect(swim(page)).toHaveAttribute("aria-current", "true");
  await expect(currentBlocks(page)).toHaveCount(1);
  expect(
    await swim(page).evaluate((node) => {
      const style = getComputedStyle(node);
      return style.outlineStyle !== "none" || style.boxShadow !== "none";
    }),
  ).toBe(true);
  await expect.poll(() => widthOf(sidebar(page))).toBeLessThan(120);
  const strips = strip(page, /Apri il fine settimana/);
  await expect(strips).toHaveCount(2);
  for (const one of await strips.all()) {
    await expect.poll(() => widthOf(one)).toBeCloseTo(44, 0);
  }
});

test("CA-17: con il fuoco nel pannello ↓ e ↑ passano all'impegno dopo e prima", async ({
  page,
  baseURL,
  week,
}) => {
  await openOnSwim(page, baseURL, week.nest);
  await panel(page).getByRole("button", { name: "Fatto" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(panelTitle(page)).toHaveText("Commercialista");
  await page.keyboard.press("ArrowUp");
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
});

test("CA-18: la striscia di domenica riapre il fine settimana; Esc rimette tutto com'era", async ({
  page,
  baseURL,
  week,
}) => {
  await openOnSwim(page, baseURL, week.nest);
  await strip(page, /^Domenica 13/).click();
  await expect(strip(page, /Apri il fine settimana/)).toHaveCount(0);
  await expect(grid(page).locator(".griglia-settimana__colonna")).toHaveCount(
    7,
  );
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(swim(page)).toBeFocused();
  await expect.poll(() => widthOf(sidebar(page))).toBeCloseTo(248, 0);
  await expect(strip(page, /Apri il fine settimana/)).toHaveCount(0);
  await expect(grid(page).locator(".griglia-settimana__colonna")).toHaveCount(
    7,
  );
});

test("CA-19: «indietro» del browser chiude il pannello e l'indirizzo resta la settimana", async ({
  page,
  baseURL,
  week,
}) => {
  await openOnSwim(page, baseURL, week.nest);
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  expect(pathOfPage(page)).toBe(WEEK_PATH);
  await expect(grid(page)).toBeVisible();
});

test("CA-20 e CA-52: a 1024 il pannello è largo 380, accanto e senza velo", async ({
  page,
  baseURL,
  week,
}) => {
  await openOnSwim(page, baseURL, week.nest);
  await page.setViewportSize({ width: 1024, height: 768 });
  // With the panel open the content is under 40rem: the hours give way to the
  // list, a moment after the resize, and the arrows of the week are new nodes.
  // Wait for that layout, or the one read below may be leaving the page.
  await expect(grid(page)).toHaveCount(0);
  await expect(panel(page).getByTestId("impegno-riga-quando")).toBeVisible();
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
  await expect
    .poll(() => widthOf(page.locator(".guscio__pannello")))
    .toBeCloseTo(380, 0);
  await expect
    .poll(async () => {
      const content = (await main(page).boundingBox())!;
      const side = (await page.locator(".guscio__pannello").boundingBox())!;
      return content.x + content.width - side.x;
    })
    .toBeLessThanOrEqual(0.5);
  // No veil: the next week button is still what a finger would hit.
  await expect
    .poll(() =>
      page
        .getByRole("button", { name: "Settimana successiva" })
        .evaluate((node) => {
          const box = node.getBoundingClientRect();
          const hit = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2,
          );
          return !!hit && node.contains(hit);
        }),
    )
    .toBe(true);
});

test("#1157: passando da 1280 a 1024 e ritorno il pannello resta montato, non rilegge l'impegno e «Modifica» resta aperto", async ({
  page,
  baseURL,
  week,
}) => {
  await openOnSwim(page, baseURL, week.nest);
  await expect(panel(page).getByTestId("impegno-riga-quando")).toBeVisible();
  await panel(page).getByRole("button", { name: "Modifica" }).click();
  const form = page.getByRole("dialog", { name: /Modifica/ });
  // Typed and not saved: it is lost if the form is closed or drawn again.
  await form.getByLabel("Titolo").fill("Nuoto Sofia, bozza");
  const node = (await panel(page).elementHandle())!;
  const reads: string[] = [];
  page.on("request", (request: Request) => {
    if (/\/rpc\/get_event_occurrence/.test(request.url())) {
      reads.push(request.url());
    }
  });
  const unchanged = async () => {
    await expect(form).toBeVisible();
    await expect(form.getByLabel("Titolo")).toHaveValue("Nuoto Sofia, bozza");
    expect(await node.evaluate((element) => element.isConnected)).toBe(true);
    expect(reads).toEqual([]);
  };

  // Under 40rem of content the hours give way to the list, and back.
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(grid(page)).toHaveCount(0);
  await expect(main(page).locator(".settimana__giorni")).toBeVisible();
  await unchanged();

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(grid(page)).toBeVisible();
  await unchanged();
});

test("CA-21: «Occupato» e «Liberi insieme» non sono pulsanti né link e non aprono il pannello", async ({
  page,
  baseURL,
  week,
}) => {
  await openComputer(page, baseURL, week.nest);
  const busy = laneCards(page, "Laura", 2).filter({ hasText: "Occupato" });
  await expect(busy).toHaveCount(1);
  await expect(busy.locator("a, button, [tabindex]")).toHaveCount(0);
  expect(await busy.evaluate((node) => node.tagName)).toBe("DIV");
  await busy.click();
  await expect(panel(page)).toHaveCount(0);
  expect(pathOfPage(page)).toBe(WEEK_PATH);

  await openComputer(page, baseURL, week.nest, { lens: "io" });
  const together = grid(page).locator(".blocco-orario--insieme").first();
  expect(
    await together.evaluate((node) => ({
      tag: node.tagName,
      inside: node.querySelectorAll("a, button, [tabindex]").length,
    })),
  ).toEqual({ tag: "DIV", inside: 0 });
  await together.click();
  await expect(panel(page)).toHaveCount(0);
  expect(pathOfPage(page)).toBe(WEEK_PATH);
});

test("CA-42: → con il pannello aperto lo chiude, cambia settimana e lascia il fuoco sulla freccia", async ({
  page,
  baseURL,
  week,
}) => {
  await openOnSwim(page, baseURL, week.nest);
  await panel(page).getByRole("button", { name: "Fatto" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`settimana=${NEXT_WEEK}$`));
  await expect(
    page.getByRole("button", { name: "Settimana successiva" }),
  ).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`settimana=${WEEK}$`));
  await expect(panel(page)).toHaveCount(0);
});

test("CA-49: aprire il pannello è un passo di cronologia, senza rileggere la settimana; Esc, «Chiudi» e «Fatto» lo tolgono", async ({
  page,
  baseURL,
  week,
}) => {
  await openComputer(page, baseURL, week.nest, { lens: "io" });
  const asked: string[] = [];
  page.on("request", (request: Request) => {
    if (
      request.resourceType() === "document" ||
      /\/rpc\/list_(calendar_events|event_overlaps)/.test(request.url())
    ) {
      asked.push(request.url());
    }
  });
  const closers = [
    () => page.keyboard.press("Escape"),
    () => panel(page).getByRole("button", { name: "Chiudi" }).click(),
    () => panel(page).getByRole("button", { name: "Fatto" }).click(),
  ];
  const before = await historyLength(page);
  for (const close of closers) {
    await enter(page);
    await expect(panel(page).getByTestId("impegno-riga-quando")).toBeVisible();
    expect(pathOfPage(page)).toBe(address(week.ids["Nuoto Sofia"]!, 9));
    expect(await historyLength(page)).toBe(before + 1);
    await close();
    await expect(panel(page)).toHaveCount(0);
    expect(pathOfPage(page)).toBe(WEEK_PATH);
    await expect(swim(page)).toBeFocused();
    await expect(swim(page)).not.toHaveAttribute("aria-current", "true");
    await expect.poll(() => widthOf(sidebar(page))).toBeCloseTo(248, 0);
  }
  expect(asked).toEqual([]);
});

test("CA-50: un altro impegno sostituisce il pannello senza nuovi passi di cronologia", async ({
  page,
  baseURL,
  week,
}) => {
  await openOnSwim(page, baseURL, week.nest);
  const before = await historyLength(page);
  await accountant(page).click();
  await expect(panelTitle(page)).toHaveText("Commercialista");
  expect(pathOfPage(page)).toBe(address(week.ids["Commercialista"]!, 10));
  expect(await historyLength(page)).toBe(before);
  await expect(accountant(page)).toHaveAttribute("aria-current", "true");
  await expect(swim(page)).not.toHaveAttribute("aria-current", "true");
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  expect(pathOfPage(page)).toBe(WEEK_PATH);
});

test("CA-51: aperto dal suo indirizzo ha l'anello, ogni blocco ha l'indirizzo del pannello ed Esc non aggiunge passi; anche nel Giorno", async ({
  page,
  baseURL,
  week,
}) => {
  await openComputer(page, baseURL, week.nest, {
    lens: "io",
    path: address(week.ids["Nuoto Sofia"]!, 9),
  });
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
  await expect(swim(page)).toHaveAttribute("aria-current", "true");
  const hrefs = await grid(page)
    .locator("a[data-blocco]")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")!));
  expect(hrefs.length).toBeGreaterThan(5);
  for (const href of hrefs) {
    expect(href.startsWith(`${WEEK_PATH}&impegno=`), href).toBe(true);
  }
  expect(await page.title()).not.toContain("Nuoto");
  const before = await historyLength(page);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  expect(pathOfPage(page)).toBe(WEEK_PATH);
  expect(await historyLength(page)).toBe(before);

  const id = week.ids["Commercialista"]!;
  await openComputer(page, baseURL, week.nest, {
    path: address(id, 10, dayPath(10)),
  });
  await expect(panelTitle(page)).toHaveText("Commercialista");
  const length = await historyLength(page);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  expect(pathOfPage(page)).toBe(dayPath(10));
  expect(await historyLength(page)).toBe(length);
});

test("CA-52: nella forma del telefono l'indirizzo del pannello diventa la pagina dell'impegno", async ({
  page,
  baseURL,
  week,
}) => {
  const id = week.ids["Nuoto Sofia"]!;
  for (const [width, height] of [
    [899, 844],
    [1280, 560],
  ] as const) {
    await openComputer(page, baseURL, week.nest, {
      path: address(id, 9),
      width,
      height,
      settle: false,
    });
    await expect(page).toHaveURL(
      new RegExp(`/impegni/${id}\\?giorno=2021-06-09$`),
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Nuoto Sofia" }),
    ).toBeVisible();
  }
});

test("CA-54: nelle corsie ↑ ↓ passano una volta per impegno e l'anello è uno solo", async ({
  page,
  baseURL,
  week,
}) => {
  await openComputer(page, baseURL, week.nest);
  await laneCards(page, "Laura", 2)
    .filter({ hasText: "Porta · Nuoto Sofia" })
    .click();
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
  await panel(page).getByRole("button", { name: "Fatto" }).focus();
  await page.keyboard.press("ArrowUp");
  await expect(panelTitle(page)).toHaveText("Pranzo con Chiara");
  await expect(currentBlocks(page)).toHaveCount(1);
  await expect(
    laneCards(page, "Laura", 2).filter({ hasText: "Pranzo con Chiara" }),
  ).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("ArrowDown");
  await expect(panelTitle(page)).toHaveText("Nuoto Sofia");
  await page.keyboard.press("ArrowDown");
  await expect(panelTitle(page)).not.toHaveText("Nuoto Sofia");
});

test("CA-48: l'indirizzo di un «Occupato» mostra la vista occupato, senza titolo", async ({
  page,
  baseURL,
  week,
}) => {
  const answers: Promise<string>[] = [];
  page.on("response", (response) => {
    const type = response.request().resourceType();
    if (!["document", "fetch", "xhr"].includes(type)) return;
    answers.push(
      Promise.race([
        response.text().catch(() => ""),
        new Promise<string>((resolve) => setTimeout(() => resolve(""), 5000)),
      ]),
    );
  });
  await openComputer(page, baseURL, week.nest, {
    path: address(week.ids["Appuntamento in banca"]!, 9),
  });
  await expect(panelTitle(page)).toHaveText("Occupato · Laura");
  await expect(panel(page)).toContainText("Oggi, mercoledì 9 giugno");
  await expect(panel(page)).toContainText(
    "Mercoledì 9, dalle 15:00 alle 16:00. Laura ha scelto di non mostrare che cos'è: tu vedi solo che in quell'ora non c'è.",
  );
  await expect(panel(page)).toContainText(
    "Se ti serve proprio quell'ora, chiediglielo: da qui non si può spostare né aprire.",
  );
  await expect(panel(page).locator("footer").getByRole("button")).toHaveText([
    "Fatto",
  ]);
  await expect(panel(page).locator("h1")).toHaveCount(0);
  await expect(currentBlocks(page)).toHaveCount(0);
  const busy = laneCards(page, "Laura", 2).filter({ hasText: "Occupato" });
  await expect(busy.locator("a, button, [tabindex]")).toHaveCount(0);
  await panel(page).getByRole("button", { name: "Fatto" }).focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  await expect(panelTitle(page)).toHaveText("Occupato · Laura");
  expect(await page.content()).not.toContain("Appuntamento in banca");
  const bodies = (await Promise.all(answers)).join("\n");
  expect(bodies).toContain("Riunione di progetto");
  expect(bodies).not.toContain("Appuntamento in banca");
  const before = await historyLength(page);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  expect(pathOfPage(page)).toBe(WEEK_PATH);
  expect(await historyLength(page)).toBe(before);
  await expect(main(page)).toBeFocused();
});

test("CA-44: «Modifica» e «Elimina» dal pannello, con la settimana che si aggiorna", async ({
  page,
  baseURL,
}) => {
  const { nest, cleanup } = await buildWeekNest();
  try {
    await openComputer(page, baseURL, nest, { lens: "io" });
    const meeting = grid(page).getByRole("link", {
      name: /Riunione di progetto/,
    });
    await meeting.click();
    await panel(page).getByRole("button", { name: "Modifica" }).click();
    const form = page.getByRole("dialog", { name: /Modifica/ });
    await expect(form).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/calendario");
    await form.getByLabel("Titolo").fill("Riunione di progetto 2");
    await form.getByRole("button", { name: "Salva" }).click();
    await expect(form).toBeHidden();
    await expect(panelTitle(page)).toHaveText("Riunione di progetto 2");
    await expect(
      grid(page).getByRole("link", { name: /Riunione di progetto 2/ }),
    ).toBeVisible({ timeout: 4000 });
    expect(pathOfPage(page)).toContain(`${WEEK_PATH}&impegno=`);

    await panel(page).getByRole("button", { name: "Elimina" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Elimina", exact: true })
      .click();
    await expect(panel(page)).toHaveCount(0);
    await expect(grid(page)).not.toContainText("Riunione di progetto");
    await expect(page.getByRole("button", { name: "Annulla" })).toBeVisible();
    expect(
      await page.evaluate(() => {
        const focused = document.activeElement;
        return (
          !!focused &&
          focused !== document.body &&
          (focused as HTMLElement).getClientRects().length > 0
        );
      }),
    ).toBe(true);
  } finally {
    await cleanup();
  }
});

test("PERCORSO-1 (computer): aggiungo dalla barra in alto, ritrovo in settimana e giorno, modifico ed elimino dal pannello", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await withNest(
    [{ name: "Ilaria", kind: "adult", color: "pomodoro", account: true }],
    async (nest) => {
      await openComputer(page, baseURL, nest, {
        who: "Ilaria",
        path: WEEK_PATH,
      });
      await page
        .getByTestId("barra-alto")
        .getByRole("link", { name: "Nuovo impegno" })
        .click();
      const add = page.getByRole("dialog", { name: "Nuovo impegno" });
      await expect(add).toBeVisible();
      await add.getByRole("textbox", { name: "Titolo" }).fill("Visita medica");
      await add.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(add).toHaveCount(0);
      await expect
        .poll(async () => {
          const { data } = await nest.users["Ilaria"]!.admin.from("events")
            .select("id, starts_at")
            .eq("household_id", nest.householdId);
          return data?.length ?? 0;
        })
        .toBe(1);
      const { data } = await nest.users["Ilaria"]!.admin.from("events")
        .select("starts_at")
        .eq("household_id", nest.householdId);
      const starts = new Date(data![0]!.starts_at as string);
      const key = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Rome",
      }).format(starts);

      await openComputer(page, baseURL, nest, {
        who: "Ilaria",
        path: `/calendario/giorno?giorno=${key}`,
      });
      const inDay = dayArea(page).getByRole("link", { name: /Visita medica/ });
      await expect(inDay).toBeVisible();
      await inDay.click();
      await expect(panelTitle(page)).toHaveText("Visita medica");
      await panel(page).getByRole("button", { name: "Modifica" }).click();
      const form = page.getByRole("dialog", { name: /Modifica/ });
      await form.getByLabel("Titolo").fill("Visita dal dentista");
      await form.getByRole("button", { name: "Salva" }).click();
      await expect(form).toBeHidden();
      await expect(
        dayArea(page).getByRole("link", { name: /Visita dal dentista/ }),
      ).toBeVisible();

      await panel(page).getByRole("button", { name: "Elimina" }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Elimina", exact: true })
        .click();
      await expect(panel(page)).toHaveCount(0);
      await expect(
        dayArea(page).getByRole("link", { name: /Visita/ }),
      ).toHaveCount(0);
      await expect(h1(page)).toBeVisible();
    },
    "Casa Ilaria",
  );
});
