import type { Page, Route } from "@playwright/test";
import { CORS } from "../fixtures/casa";
import {
  createEvent,
  day,
  desktopOnly,
  expect,
  grid,
  h1,
  laneCards,
  lanes,
  main,
  openComputer,
  panel,
  test,
  WEEK_PATH,
  widthOf,
  withNest,
  type MemberSpec,
} from "../fixtures/calendario-computer";

// A4c (#671), the window of the message, the states of the page and the looks
// that are measured: CA-24 … CA-30, CA-35 … CA-38, CA-45 … CA-47.

desktopOnly();

const EXPECTED = [
  "*La settimana di Casa Bianchi*",
  "7 – 13 giugno",
  "",
  "*Mer 9* · 08:10 scuola. Porta Laura · 17:00 nuoto Sofia. Porta Laura, riprende Marco",
  "*Gio 10* · 17:00 danza Sofia · 18:00 calcio Tommaso. Porta Marco",
  "",
  "*Da decidere*",
  "Chi porta Sofia giovedì (17:00 danza Sofia)",
].join("\n");

const send = (page: Page) => page.getByTestId("manda-settimana");
const window_ = (page: Page) =>
  page.getByRole("dialog", { name: "Il messaggio della settimana" });
const messageText = (page: Page) => page.getByTestId("messaggio-testo");
const copyButton = (page: Page) =>
  window_(page).getByRole("button", { name: "Copia" });
const whatsApp = (page: Page) =>
  window_(page).getByRole("link", { name: "Apri WhatsApp" });

async function openMessage(page: Page) {
  await send(page).click();
  await expect(window_(page)).toBeVisible();
  await expect(messageText(page)).toContainText("La settimana di Casa Bianchi");
}

/** Answers the reads of `pattern` with 500, preflight included. */
async function fail500(page: Page, pattern: string) {
  await page.route(pattern, (route: Route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({ code: "XX000", message: "fake failure" }),
        }),
  );
}

/**
 * Reads the week again with the clock stopped at 15:52, so «salvati alle» is
 * exact, then lets the clock run (retries of a failed read use timers).
 */
async function rereadAt1552(page: Page) {
  const answers = [
    "list_calendar_events",
    "list_event_overlaps",
    "list_rides",
  ].map((name) =>
    page.waitForResponse(
      (response) =>
        response.url().includes(name) &&
        response.request().method() !== "OPTIONS",
    ),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  for (const answer of answers) await (await answer).finished();
  // One turn of the page, so the state of the new reading is drawn.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        channel.port2.postMessage(null);
      }),
  );
  await page.clock.resume();
}

test.describe("messaggio", () => {
  test("CA-24, CA-25 e CA-26: la finestra, la copia con l'avviso di 5 secondi e WhatsApp", async ({
    page,
    context,
    baseURL,
    week,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: baseURL,
    });
    await context.route("https://wa.me/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "ok" }),
    );
    await openComputer(page, baseURL, week.nest);
    const address = page.url();
    await openMessage(page);
    expect(page.url()).toBe(address);
    expect(await messageText(page).innerText()).toContain(
      "scuola. Porta Laura",
    );
    const footer = window_(page).locator(
      'a:has-text("Apri WhatsApp"), button:has-text("Copia")',
    );
    await expect(footer).toHaveText(["Apri WhatsApp", "Copia"]);
    const href = `https://wa.me/?text=${encodeURIComponent(EXPECTED)}`;
    await expect(whatsApp(page)).toHaveAttribute("href", href);
    const opened = context.waitForEvent("page");
    await whatsApp(page).click();
    const tab = await opened;
    await tab.waitForURL(href);
    await tab.close();

    // From here the clock moves only by hand: the 5 seconds are exact.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await copyButton(page).click();
    const toast = page.getByText("Copiato. Incollalo dove vuoi.");
    await expect(toast).toBeVisible();
    await expect(window_(page)).toHaveCount(0);
    await page.mouse.move(0, 0);
    await expect(
      page.getByRole("button", { name: "Apri WhatsApp" }),
    ).toBeVisible();
    await expect(send(page)).toBeFocused();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      EXPECTED,
    );
    await page.clock.runFor(4400);
    await expect(toast).toBeVisible();
    await page.clock.runFor(1100);
    await expect(toast).toHaveCount(0);
  });

  test("CA-27: senza rete il messaggio è quello della settimana delle 15:52, con «Riprova»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { pause: true });
    await rereadAt1552(page);
    await page.route("**/rest/v1/**", (route) =>
      route.abort("internetdisconnected"),
    );
    await send(page).click();
    // The reading of the Nest retries by itself (1, 2 and 4 s) before it
    // gives up: the criterion sets no time.
    await expect(window_(page)).toContainText(
      "Senza rete. Il messaggio è fatto con la settimana com'era alle 15:52: rileggilo prima di mandarlo.",
      { timeout: 20_000 },
    );
    await expect(
      window_(page).getByRole("button", { name: "Riprova" }),
    ).toBeVisible();
    await expect(messageText(page)).toContainText("Chi porta Sofia giovedì");
    await expect(copyButton(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(copyButton(page)).toBeEnabled();
  });

  test("CA-27: con un 500 e nessun dato c'è l'errore di A4 e i pulsanti sono inattivi", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    await fail500(page, "**/rest/v1/households*");
    await send(page).click();
    await expect(window_(page)).toContainText(
      "Non riusciamo a preparare il messaggio. Controlla la connessione e riprova.",
    );
    await expect(window_(page)).not.toContainText("Senza rete");
    await expect(copyButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect(whatsApp(page)).toHaveAttribute("aria-disabled", "true");
  });

  test("CA-28: chiusa con la X o con Esc il fuoco torna su «Manda la settimana»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    await openMessage(page);
    await window_(page).getByRole("button", { name: "Chiudi" }).click();
    await expect(window_(page)).toHaveCount(0);
    await expect(send(page)).toBeFocused();
    await openMessage(page);
    await page.keyboard.press("Escape");
    await expect(window_(page)).toHaveCount(0);
    await expect(send(page)).toBeFocused();
  });

  test("CA-45: con gli appunti rifiutati la finestra resta, con l'avviso e il testo selezionato", async ({
    page,
    baseURL,
    week,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("no")) },
      });
    });
    await openComputer(page, baseURL, week.nest);
    await openMessage(page);
    await copyButton(page).click();
    await expect(window_(page)).toContainText(
      "Non riusciamo a copiare. Seleziona il testo e copialo a mano.",
    );
    await expect(window_(page)).toBeVisible();
    await expect(page.getByText("Copiato.")).toHaveCount(0);
    const selected = await page.evaluate(() =>
      window.getSelection()!.toString(),
    );
    for (const line of EXPECTED.split("\n").filter(Boolean)) {
      expect(selected).toContain(line.replaceAll("*", ""));
    }
  });
});

test.describe("stati", () => {
  test("CA-29: con la lettura trattenuta ci sono teste e ore, lo scheletro e nessun blocco", async ({
    page,
    baseURL,
    week,
  }) => {
    await page.route("**/rest/v1/rpc/list_calendar_events*", () => {});
    await openComputer(page, baseURL, week.nest, {
      lens: "io",
      settle: false,
    });
    await expect(grid(page)).toBeVisible();
    await expect(grid(page).locator(".griglia-settimana__giorno")).toHaveCount(
      7,
    );
    await expect(grid(page).locator(".colonna-ore__ora")).toHaveCount(24);
    await expect(
      page.locator('[aria-busy="true"]').filter({
        hasText: "Caricamento in corso",
      }),
    ).toBeVisible();
    await expect(grid(page).locator("a[data-blocco]")).toHaveCount(0);
  });

  test("CA-30: un 500 dopo una lettura lascia i blocchi sotto l'avviso con «Riprova»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { lens: "io", pause: true });
    await rereadAt1552(page);
    await fail500(page, "**/rest/v1/rpc/list_event_overlaps*");
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    const alert = page.getByText(
      "Non riusciamo ad aggiornare il calendario. Vedi gli impegni salvati alle 15:52.",
    );
    await expect(alert).toBeVisible();
    await expect(
      main(page).getByRole("button", { name: "Riprova" }),
    ).toBeVisible();
    expect((await alert.boundingBox())!.y).toBeLessThan(
      (await h1(page).boundingBox())!.y,
    );
    await expect(
      grid(page).getByRole("link", { name: /Riunione di progetto/ }),
    ).toBeVisible();
  });

  test("CA-30: un 500 alla prima lettura mostra la pagina d'errore con «Riprova»", async ({
    page,
    baseURL,
    week,
  }) => {
    await fail500(page, "**/rest/v1/rpc/list_calendar_events*");
    await openComputer(page, baseURL, week.nest, { settle: false });
    await expect(page.getByText("Questa pagina non si è caricata")).toBeVisible(
      { timeout: 30_000 },
    );
    await expect(lanes(page)).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(lanes(page)).toContainText("Nuoto Sofia");
  });
});

const style = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((node) => {
      const computed = getComputedStyle(node);
      return {
        size: computed.fontSize,
        weight: computed.fontWeight,
        color: computed.color,
        background: computed.backgroundColor,
      };
    });
const tokenColor = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    document.body.appendChild(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
const TRANSPARENT = "rgba(0, 0, 0, 0)";
/**
 * Text size of the document. The page measures its content in rem on a resize,
 * as a browser setting applied at load would be read.
 */
const scaleText = (page: Page, percent: number) =>
  page.evaluate((value) => {
    document.documentElement.style.fontSize = `${value}%`;
    window.dispatchEvent(new Event("resize"));
  }, percent);

/** Box, name and number of each head of the grid or of the lanes. */
const heads = (page: Page, head: string, name: string, number: string) =>
  page.locator(head).evaluateAll(
    (nodes, [nameSelector, numberSelector]) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        const label = node.querySelector(nameSelector!)!;
        const figure = node.querySelector(numberSelector!)!;
        const a = label.getBoundingClientRect();
        const b = figure.getBoundingClientRect();
        return {
          text: label.textContent,
          current: node.getAttribute("aria-current"),
          height: box.height,
          left: box.left,
          nameLeft: a.left,
          nameRight: a.right,
          nameCentre: a.top + a.height / 2,
          numberLeft: b.left,
          numberCentre: b.top + b.height / 2,
          disk: { width: b.width, height: b.height },
          fill: getComputedStyle(figure).backgroundColor,
          ink: getComputedStyle(figure).color,
          headFill: getComputedStyle(node).backgroundColor,
          buttons: node.querySelectorAll("button, a").length,
        };
      }),
    [name, number] as const,
  );

test.describe("teste e strisce", () => {
  test("CA-35: le teste della griglia, con il disco di 28 pieno solo oggi e di 39 al 150%", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { lens: "io" });
    const read = () =>
      heads(
        page,
        ".griglia-settimana__giorno",
        ".griglia-settimana__nome",
        ".griglia-settimana__numero",
      );
    const all = await read();
    expect(all.map((head) => head.text)).toEqual([
      "lun",
      "mar",
      "mer",
      "gio",
      "ven",
      "sab",
      "dom",
    ]);
    expect(await style(page, ".griglia-settimana__nome")).toMatchObject({
      size: "12px",
      weight: "400",
      color: await tokenColor(page, "--color-inchiostro-2"),
    });
    expect(await style(page, ".griglia-settimana__numero")).toMatchObject({
      size: "18px",
      weight: "700",
    });
    for (const [index, head] of all.entries()) {
      const today = index === 2;
      expect(head.current).toBe(today ? "date" : null);
      expect(Math.abs(head.disk.width - 28)).toBeLessThanOrEqual(1);
      expect(Math.abs(head.disk.height - 28)).toBeLessThanOrEqual(1);
      expect(head.height).toBeGreaterThanOrEqual(63.5);
      expect(Math.abs(head.nameCentre - head.numberCentre)).toBeLessThan(4);
      if (!today) expect(head.fill).toBe(TRANSPARENT);
    }
    expect(all[2]!.fill).toBe(await tokenColor(page, "--color-pieno"));
    expect(all[2]!.ink).toBe(await tokenColor(page, "--color-latte"));

    await page.setViewportSize({ width: 1440, height: 900 });
    await scaleText(page, 150);
    await expect
      .poll(async () => Math.round((await read())[2]!.disk.width))
      .toBe(39);
    const today = (await read())[2]!;
    expect(Math.abs(today.disk.height - 39)).toBeLessThanOrEqual(1);
    expect(
      await page
        .locator(".griglia-settimana__giorno.is-oggi")
        .evaluate(
          (node) =>
            node.scrollWidth <= node.clientWidth + 1 &&
            node.scrollHeight <= node.clientHeight + 1,
        ),
    ).toBe(true);
  });

  test("CA-36: le teste delle corsie, a sinistra, alte 80 e con il disco di 32 solo oggi", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    const all = await heads(
      page,
      "th.corsie__giorno",
      ".corsie__giorno-nome",
      ".corsie__giorno-numero",
    );
    expect(all).toHaveLength(7);
    expect(await style(page, ".corsie__giorno-nome")).toMatchObject({
      size: "13px",
      weight: "600",
    });
    expect(await style(page, ".corsie__giorno-numero")).toMatchObject({
      size: "18px",
      weight: "700",
    });
    for (const [index, head] of all.entries()) {
      const today = index === 2;
      expect(head.text).toBe(head.text!.toLowerCase());
      expect(head.buttons).toBe(0);
      expect(head.current).toBe(today ? "date" : null);
      expect(Math.abs(head.height - 80)).toBeLessThanOrEqual(1);
      expect(Math.abs(head.nameCentre - head.numberCentre)).toBeLessThan(6);
      // Left, not centred: the number follows the name.
      expect(head.nameLeft - head.left).toBeLessThanOrEqual(16);
      expect(head.numberLeft).toBeGreaterThanOrEqual(head.nameRight);
      expect(head.numberLeft - head.nameRight).toBeLessThanOrEqual(12);
      if (today) {
        expect(Math.abs(head.disk.width - 32)).toBeLessThanOrEqual(1);
        expect(Math.abs(head.disk.height - 32)).toBeLessThanOrEqual(1);
        expect(head.fill).not.toBe(TRANSPARENT);
        expect(head.headFill).toBe("rgb(255, 255, 255)");
      } else {
        expect(head.fill).toBe(TRANSPARENT);
      }
    }
  });

  test("CA-37 e CA-38: al 150% il segno di domenica sta all'altezza delle 11:00 e la testa nei 44", async ({
    page,
    baseURL,
  }) => {
    const people: MemberSpec[] = [
      { name: "Marco", kind: "adult", color: "pomodoro", account: true },
      { name: "Laura", kind: "adult", color: "glicine" },
    ];
    await withNest(people, async (nest) => {
      await createEvent(nest, "Marco", {
        title: "Pranzo dai nonni",
        day: day(13),
        from: "11:00",
        to: "12:00",
      });
      await openComputer(page, baseURL, nest, {
        lens: "io",
        width: 1440,
        height: 900,
      });
      for (const percent of [150, 175]) {
        await scaleText(page, percent);
        const sunday = page.getByRole("button", {
          name: "Domenica 13, 1 impegno. Apri il fine settimana",
        });
        await expect(sunday).toBeVisible();
        const mark = sunday.locator(".griglia-settimana__segno");
        const friday = grid(page).getByTestId(`colonna-${day(11)}`);
        // Soft: CA-38 below is checked even when the mark is off.
        await expect
          .configure({ soft: true })
          .poll(async () => {
            const column = (await friday.boundingBox())!;
            const top = (await mark.boundingBox())!.y;
            return Math.abs(top - (column.y + (11 * column.height) / 24));
          })
          .toBeLessThanOrEqual(1);
        await expect.poll(() => widthOf(sunday)).toBeCloseTo(44, 0);
        const head = page.locator(
          ".griglia-settimana__striscia-testa--seconda",
        );
        expect(
          await head.evaluate(
            (node) =>
              node.scrollWidth <= node.clientWidth &&
              [...node.children].every((child) => {
                const a = child.getBoundingClientRect();
                const b = node.getBoundingClientRect();
                return a.left >= b.left - 0.5 && a.right <= b.right + 0.5;
              }),
          ),
        ).toBe(true);
      }
    });
  });
});

test.describe("affiancati e viaggi", () => {
  test("CA-46: quattro impegni alla stessa ora: parti di almeno 44 e «altri N» verso il giorno", async ({
    page,
    baseURL,
  }) => {
    await withNest(
      [{ name: "Marco", kind: "adult", color: "pomodoro", account: true }],
      async (nest) => {
        for (const title of ["Uno", "Due", "Tre", "Quattro"]) {
          await createEvent(nest, "Marco", {
            title,
            day: day(10),
            from: "17:00",
            to: "18:00",
          });
        }
        await openComputer(page, baseURL, nest, { lens: "io" });
        const column = grid(page).getByTestId(`colonna-${day(10)}`);
        const blocks = column.locator("a[data-blocco]");
        // All four cross: the name of «altri N» says it too (#1200 CA-1).
        const more = column.getByRole("link", {
          name: /^altri \d, alla stessa ora$/,
        });
        await expect(more).toHaveCount(1);
        const shown = await blocks.count();
        expect(shown).toBeGreaterThanOrEqual(1);
        await expect(more).toHaveText(`altri ${4 - shown}`);
        for (const part of [...(await blocks.all()), more]) {
          expect(await widthOf(part)).toBeGreaterThanOrEqual(44);
        }
        const lastBlock = (await blocks.last().boundingBox())!;
        expect((await more.boundingBox())!.x).toBeGreaterThan(lastBlock.x);
        await expect(more).toHaveAttribute(
          "href",
          `/calendario/giorno?giorno=${day(10)}`,
        );
      },
    );
  });

  test("CA-47: con un luogo a venti minuti la scheda dice «7:50, uscita da casa»", async ({
    page,
    baseURL,
  }) => {
    await withNest(
      [
        { name: "Marco", kind: "adult", color: "pomodoro", account: true },
        { name: "Laura", kind: "adult", color: "glicine" },
        { name: "Sofia", kind: "child", color: "salvia" },
      ],
      async (nest) => {
        const id = await createEvent(nest, "Marco", {
          title: "Scuola",
          day: day(9),
          from: "8:10",
          to: "12:30",
          participants: ["Sofia"],
          escort: "Laura",
          location: "Scuola",
        });
        const admin = nest.users["Marco"]!.admin;
        const { data: place, error } = await admin
          .from("places")
          .insert({
            household_id: nest.householdId,
            name: "Scuola",
            category: "school",
            travel_minutes: 20,
            travel_mode: "car",
          })
          .select("id")
          .single();
        expect(error).toBeNull();
        const { error: linkError } = await admin
          .from("events")
          .update({ place_id: place!.id as string })
          .eq("id", id);
        expect(linkError).toBeNull();

        await openComputer(page, baseURL, nest, { path: WEEK_PATH });
        const card = laneCards(page, "Laura", 2);
        await expect(card.locator(".corsie__scheda-titolo")).toHaveText(
          "Porta · Scuola",
        );
        await expect(card.locator(".corsie__scheda-ora")).toHaveText(
          "7:50, uscita da casa",
        );
        await card.click();
        await expect(panel(page)).toBeVisible();
      },
    );
  });
});
