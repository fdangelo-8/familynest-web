import { expect, test, type Page } from "@playwright/test";
import { ICON_PATHS } from "../../src/components/ui/Icon/icon-paths";
import {
  formatTimeRange,
  formatTimeRangeCompact,
} from "../../src/lib/datetime";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces of the calendar on the computer (A4c, #671, request #796):
// tokens, balloon of an «impegno», toast with an action, week block, weekend
// strip, lanes made of blocks, three icons, compact time range.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

async function openGallery(page: Page, width = 1280, height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto("/design-system?calendario-computer=1");
  await expect(page.locator("#calendario-computer")).toBeAttached();
  await waitHydrated(page.getByTestId("fumetto-impegno-prova"));
}

const tid = (page: Page, id: string) => page.getByTestId(id);

/** Measures a length or a font size written as a token, in the page. */
async function measure(
  page: Page,
  token: string,
  property: "width" | "fontSize" | "lineHeight",
) {
  return page.evaluate(
    ([name, prop]) => {
      const probe = document.createElement("div");
      if (prop === "width") probe.style.width = `var(${name})`;
      else if (prop === "fontSize") probe.style.fontSize = `var(${name})`;
      else probe.style.lineHeight = `var(${name})`;
      document.body.append(probe);
      const style = getComputedStyle(probe);
      const value =
        prop === "width"
          ? style.width
          : prop === "fontSize"
            ? style.fontSize
            : style.lineHeight;
      probe.remove();
      return value;
    },
    [token, property] as const,
  );
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  test(`CA-1: valori dei token, tema ${aspetto}`, async ({ page }) => {
    await openGallery(page);
    await page.evaluate((value) => {
      document.documentElement.setAttribute("data-aspetto", value);
    }, aspetto);
    expect(await measure(page, "--size-ora-desktop", "width")).toBe("45px");
    expect(await measure(page, "--size-ora-tocco", "width")).toBe("47px");
    expect(await measure(page, "--size-colonna-ore", "width")).toBe("52px");
    expect(await measure(page, "--size-colonna-nomi", "width")).toBe("132px");
    expect(await measure(page, "--text-impegno-size", "fontSize")).toBe("12px");
    expect(await measure(page, "--text-impegno-line", "lineHeight")).toBe(
      "15px",
    );
    expect(await measure(page, "--text-impegno-stretto-size", "fontSize")).toBe(
      "11px",
    );
    expect(
      await measure(page, "--text-impegno-stretto-line", "lineHeight"),
    ).toBe("13px");
  });
}

test("CA-2: l'ora della settimana è 45 px, 47 con il dito", async ({
  page,
}) => {
  await openGallery(page);
  const column = tid(page, "colonna-esempio");
  // 24 hours (00:00 to 24:00, A4c #671)
  await expect
    .poll(async () => (await column.boundingBox())?.height)
    .toBe(24 * 45);
  await page.evaluate(() => {
    document.documentElement.dataset.gesto = "tocco";
  });
  await expect
    .poll(async () => (await column.boundingBox())?.height)
    .toBe(24 * 47);
});

async function tabTo(page: Page, testId: string) {
  // A key press first, so the focus that follows counts as «from the
  // keyboard» (:focus-visible); the gallery has too many controls to count Tabs.
  await page.getByTestId(testId).focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByTestId(testId)).toBeFocused();
}

const BALLOON = ".fumetto-impegno";
const DETAIL = "Mercoledì 9, 9:30–11:00 · alla stessa ora di «Dentista»";

test("CA-4: al fuoco il fumetto compare subito con due righe; Esc lo toglie, il fuoco resta", async ({
  page,
}) => {
  await openGallery(page);
  const button = tid(page, "fumetto-impegno-prova");
  await tabTo(page, "fumetto-impegno-prova");
  const balloon = page.locator(BALLOON);
  await expect(balloon).toBeVisible();
  await expect(balloon.locator(".fumetto-impegno__titolo")).toHaveText(
    "Riunione di progetto",
  );
  await expect(balloon.locator(".fumetto-impegno__dettaglio")).toHaveText(
    DETAIL,
  );
  const id = await balloon.getAttribute("id");
  await expect(button).toHaveAttribute("aria-describedby", id ?? "");
  await page.keyboard.press("Escape");
  await expect(balloon).toHaveCount(0);
  await expect(button).toBeFocused();
});

test("CA-5: con il mouse il fumetto non c'è a 300 ms e c'è a 400 ms", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-10-20T10:00:00Z") });
  await openGallery(page);
  await page.clock.pauseAt(new Date("2026-10-20T10:01:00Z"));
  await tid(page, "fumetto-impegno-prova").hover();
  await page.clock.runFor(300);
  await expect(page.locator(BALLOON)).toHaveCount(0);
  await page.clock.runFor(100);
  await expect(page.locator(BALLOON)).toBeVisible();
});

test("CA-6: con il tocco il fumetto non compare", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-20T10:00:00Z") });
  await openGallery(page);
  await page.evaluate(() => {
    document.documentElement.dataset.gesto = "tocco";
  });
  await page.clock.pauseAt(new Date("2026-10-20T10:01:00Z"));
  await tid(page, "fumetto-impegno-prova").hover();
  await page.clock.runFor(600);
  await expect(page.locator(BALLOON)).toHaveCount(0);
});

test("fumetto: sotto l'elemento, dentro la finestra e largo al massimo 300 px", async ({
  page,
}) => {
  await openGallery(page);
  await tabTo(page, "fumetto-impegno-prova");
  const box = await page.locator(BALLOON).boundingBox();
  const target = await tid(page, "fumetto-impegno-prova").boundingBox();
  expect(box).not.toBeNull();
  expect(target).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(target!.y + target!.height);
  expect(box!.y - (target!.y + target!.height)).toBeLessThanOrEqual(5);
  expect(box!.width).toBeLessThanOrEqual(300);
  expect(box!.x).toBeGreaterThanOrEqual(0);
});

test("CA-8 e CA-9: toast con azione a testo libero e toast con «Annulla»", async ({
  page,
}) => {
  await openGallery(page);
  const toast = tid(page, "toast");
  await tid(page, "toast-azione-mostra").click();
  await expect(toast).toContainText("Copiato. Incollalo dove vuoi.");
  await expect(toast.getByRole("button")).toHaveCount(1);
  await toast
    .getByRole("button", { name: "Apri WhatsApp", exact: true })
    .click();
  await expect(tid(page, "toast-azione-aperta")).toHaveText("Aperto: 1");
  await expect(toast).toHaveCount(0);
  // onClose once, not twice (the action and the end of the toast)
  await expect(tid(page, "toast-azione-chiuso")).toHaveText("Chiuso: 1");

  // without a click it goes away after 5 seconds
  await tid(page, "toast-azione-mostra").click();
  await expect(toast).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(toast).toBeHidden({ timeout: 8000 });
  await expect(tid(page, "toast-azione-aperta")).toHaveText("Aperto: 1");
  await expect(tid(page, "toast-azione-chiuso")).toHaveText("Chiuso: 2");
});

test("CA-4: aperto con il Tab dentro un'area che scorre, il fumetto resta e segue l'elemento", async ({
  page,
}) => {
  await openGallery(page);
  const area = tid(page, "area-scorrevole");
  await tid(page, "area-scorrevole-1").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
  const last = tid(page, "area-scorrevole-fine");
  await expect(last).toBeFocused();
  expect(await area.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  const balloon = page.locator(BALLOON);
  await expect(balloon).toBeVisible();
  await expect(balloon.locator(".fumetto-impegno__titolo")).toHaveText(
    "Nuoto Sofia",
  );
  // it stays under (or over) the element after the scroll
  await expect
    .poll(async () => {
      const b = await balloon.boundingBox();
      const t = await last.boundingBox();
      return Math.abs(b!.y - (t!.y + t!.height)) <= 5;
    })
    .toBe(true);
});

test("strisce del fine settimana: a destra, la colonna delle ore resta la prima", async ({
  page,
}) => {
  await openGallery(page);
  const grid = tid(page, "settimana-esempio");
  const hours = await grid.locator(".colonna-ore").boundingBox();
  const grid0 = await grid.boundingBox();
  const days = await grid
    .locator(".griglia-settimana__giorno")
    .last()
    .boundingBox();
  await expect(tid(page, "striscia-esempio")).toHaveCount(2);
  const first = await tid(page, "striscia-esempio").first().boundingBox();
  const second = await tid(page, "striscia-esempio").last().boundingBox();
  // the hours column starts at the left edge of the grid
  expect(Math.abs(hours!.x - grid0!.x)).toBeLessThanOrEqual(1);
  // the strips come after the five days, side by side, at the right edge
  expect(first!.x).toBeGreaterThanOrEqual(days!.x + days!.width - 1);
  expect(second!.x).toBeGreaterThanOrEqual(first!.x + first!.width - 1);
  // (R8: the room of the scrollbar stays at the right, `scrollbar-gutter`)
  const inner = await grid
    .locator(".griglia-settimana__ore")
    .evaluate((node) => node.clientWidth);
  expect(
    Math.abs(second!.x + second!.width - (grid0!.x + inner)),
  ).toBeLessThanOrEqual(1);
  // their heads start at the top of the grid, with the heads of the days,
  // and each body starts where its head ends (R3, two pieces)
  const head = await tid(page, "striscia-testa-esempio").first().boundingBox();
  expect(Math.abs(head!.y - grid0!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(first!.y - (head!.y + head!.height))).toBeLessThanOrEqual(1);
  expect(Math.abs(first!.x - head!.x)).toBeLessThanOrEqual(1);
  expect(first!.x).toBeGreaterThan(hours!.x + hours!.width);
});

test("CA-9: il toast con onUndo ha il solo «Annulla»", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/design-system");
  await waitHydrated(page.getByTestId("toast-mostra"));
  await page.getByTestId("toast-mostra").click();
  const toast = tid(page, "toast");
  await expect(toast.getByRole("button")).toHaveCount(1);
  await expect(
    toast.getByRole("button", { name: "Annulla", exact: true }),
  ).toBeVisible();
});

test("CA-10: blocco di 15 minuti alto almeno 44 px; con un titolo lungo cresce senza tagliarlo", async ({
  page,
}) => {
  await openGallery(page);
  const short = await tid(page, "blocco-15-minuti").boundingBox();
  expect(short!.height).toBeGreaterThanOrEqual(44);
  const long = tid(page, "blocco-titolo-lungo");
  await expect(long).toContainText("Riunione di progetto con le famiglie");
  const cut = await long.evaluate(
    (node) => node.scrollHeight > node.clientHeight + 1,
  );
  expect(cut).toBe(false);
  const longBox = await long.boundingBox();
  expect(longBox!.height).toBeGreaterThan(44);
  // the text is 12 px with a line of 15
  const size = await tid(page, "blocco-15-minuti")
    .locator(".blocco-orario__titolo")
    .evaluate((node) => getComputedStyle(node).fontSize);
  expect(size).toBe("12px");
});

test("CA-11: la striscia è un button largo 44 px (±1) con barre di 8 px", async ({
  page,
}) => {
  await openGallery(page);
  const strip = tid(page, "striscia-esempio").first();
  expect(await strip.evaluate((node) => node.tagName)).toBe("BUTTON");
  const box = await strip.boundingBox();
  expect(Math.abs(box!.width - 44)).toBeLessThanOrEqual(1);
  const mark = await tid(page, "segno-esempio").first().boundingBox();
  // R5: 8 wide, as tall as the block of one hour (45, or 47 with a finger)
  expect(mark!.width).toBe(8);
  expect([41, 43]).toContain(mark!.height);
});

test("CA-12: corsie a blocchi, nomi larghi 132 px e schede alte almeno 44 px", async ({
  page,
}) => {
  await openGallery(page);
  const lanes = tid(page, "corsie-esempio");
  const name = await lanes.locator(".corsie__persona").first().boundingBox();
  expect(name!.width).toBe(132);
  for (const card of await lanes.locator(".corsie__scheda").all()) {
    const box = await card.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  // «Occupato»: not a control, without the bar of the person
  const busy = tid(page, "scheda-occupato");
  expect(await busy.evaluate((node) => node.tagName)).toBe("DIV");
  expect(await busy.evaluate((node) => getComputedStyle(node).boxShadow)).toBe(
    "none",
  );
});

test("CA-13: le icone nuove sono nello sprite e nei percorsi", async ({
  page,
}) => {
  await openGallery(page);
  for (const name of ["graduation-cap", "external-link", "arrow-down"]) {
    expect(ICON_PATHS).toHaveProperty(name);
    await expect(page.locator(`svg.sprite-icone #i-${name}`)).toHaveCount(1);
  }
  expect(ICON_PATHS["arrow-down"]).toBe(
    '<path d="M12 5v14" /> <path d="m19 12-7 7-7-7" />',
  );
  expect(ICON_PATHS["external-link"]).toBe(
    '<path d="M15 3h6v6" /> <path d="M10 14 21 3" /> <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />',
  );
  expect(ICON_PATHS["graduation-cap"]).toBe(
    '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /> <path d="M22 10v6" /> <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />',
  );
  await expect(page.locator("svg.sprite-icone symbol")).toHaveCount(
    Object.keys(ICON_PATHS).length,
  );
});

test("CA-14: orario compatto «9:30–11:00», anche nel cambio dell'ora legale", () => {
  const cases: Array<[string, string]> = [
    ["2026-06-09T07:30:00Z", "2026-06-09T09:00:00Z"],
    // last Sunday of March and of October
    ["2026-03-29T07:30:00Z", "2026-03-29T09:00:00Z"],
    ["2026-10-25T08:30:00Z", "2026-10-25T10:00:00Z"],
  ];
  for (const [start, end] of cases) {
    expect(formatTimeRangeCompact(start, end)).toBe("9:30–11:00");
    expect(formatTimeRange(start, end)).toBe("9:30 – 11:00");
  }
});

test("contorno degli affiancati: racchiude i due blocchi, non è una linea", async ({
  page,
}) => {
  await openGallery(page);
  const outline = page.locator(".sovrapposti--settimana");
  const outer = await outline.boundingBox();
  const parts = page.locator(".blocco-orario--affiancato");
  await expect(parts).toHaveCount(2);
  const a = await parts.nth(0).boundingBox();
  const b = await parts.nth(1).boundingBox();
  expect(outer!.height).toBeGreaterThanOrEqual(40);
  expect(outer!.width).toBeGreaterThan(a!.width + b!.width - 1);
  expect(outer!.x).toBeLessThanOrEqual(a!.x + 1);
  expect(outer!.x + outer!.width).toBeGreaterThanOrEqual(b!.x + b!.width - 1);
  expect(outer!.y).toBeLessThanOrEqual(a!.y + 1);
  expect(outer!.y + outer!.height).toBeGreaterThanOrEqual(
    Math.max(a!.y + a!.height, b!.y + b!.height) - 1,
  );
});

test("le strisce ricevono il fuoco dopo Ven, in ordine", async ({ page }) => {
  await openGallery(page);
  await tid(page, "blocco-aperto").focus();
  await page.keyboard.press("Tab");
  await expect(tid(page, "striscia-esempio").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(tid(page, "striscia-esempio").last()).toBeFocused();
});

test("etichette delle ore: appena sotto la loro riga", async ({ page }) => {
  await openGallery(page);
  const column = await tid(page, "colonna-esempio").boundingBox();
  const label = await page
    .locator(".griglia-settimana .colonna-ore__ora")
    .first()
    .boundingBox();
  // the first rule is at the top of the first hour: the label starts there
  expect(label!.y).toBeGreaterThanOrEqual(column!.y - 1);
  expect(label!.y).toBeLessThanOrEqual(column!.y + 4);
});
