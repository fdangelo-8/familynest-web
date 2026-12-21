import { expect, test, type Page } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";

// #862: keyboard, accessible names, aria attributes, touch area and caption
// length of the examples of the action of the page in the bars.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

async function open(page: Page) {
  await page.goto("/design-system");
  await waitHydrated(page.getByTestId("ds-riga-persona"));
}

test("telefono: «Modifica» ha nome, aria-haspopup, area 44 e fuoco visibile", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "testata del telefono");
  await open(page);
  const example = page.getByTestId("ds-barra-testo-telefono");
  const button = example.getByRole("button", {
    name: "Modifica la scheda di Sofia",
    exact: true,
  });
  await expect(button).toHaveAttribute("aria-haspopup", "dialog");
  await expect(button).not.toHaveAttribute("aria-pressed", /.*/);
  const box = await button.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.width).toBeGreaterThanOrEqual(44);
  await button.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  const outline = await button.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
  });
  expect(outline.style).not.toBe("none");
  expect(outline.width).toBeGreaterThan(0);
});

test("computer: ordine del fuoco secondaria, Cerca, Notifiche", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "barra del computer");
  await open(page);
  const example = page.getByTestId("ds-barra-secondaria");
  // The action is registered in the bar by an effect after hydration: wait
  // for it (and for «Cerca») before reading the focus order, or the list can
  // be taken while the bar still lacks the action (#945)
  await waitHydrated(example);
  await expect(
    example.getByRole("button", {
      name: "Modifica la scheda di Sofia",
      exact: true,
    }),
  ).toBeVisible();
  await expect(example.getByRole("button", { name: /^Cerca/ })).toBeVisible();
  const names = await example
    .locator("button, a")
    .evaluateAll((els) =>
      els
        .filter((e) => (e as HTMLElement).offsetParent)
        .map((e) => e.getAttribute("aria-label") ?? e.textContent?.trim()),
    );
  expect(names[0]).toBe("Modifica la scheda di Sofia");
  expect(names[1]).toMatch(/^Cerca/);
  const secondary = example.getByRole("button", {
    name: "Modifica la scheda di Sofia",
    exact: true,
  });
  await expect(secondary).toHaveAttribute("aria-haspopup", "dialog");
  await expect(secondary).toHaveText("Modifica");
});

test("computer: la primaria ha aria-keyshortcuts N e nome «Nuova idea»", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "barra del computer");
  // The key N only in the scenario: in the whole gallery it would take it
  await page.goto("/design-system?barra-azioni=1");
  await waitHydrated(page.getByTestId("ds-barra-campo"));
  const primary = page
    .getByTestId("barra-alto")
    .getByRole("button", { name: /^Nuova idea/ });
  await expect(primary).toHaveAttribute("aria-keyshortcuts", "N");
  await expect(primary).toHaveAttribute("aria-haspopup", "dialog");
});

test("scenario: inattiva con aria-disabled, nessuna trappola con Tab", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "barra del computer");
  await page.goto("/design-system?barra-azioni=1");
  await waitHydrated(page.getByTestId("ds-barra-campo"));
  await page
    .getByRole("button", { name: "Rendi inattiva la primaria" })
    .click();
  const primary = page.getByRole("button", { name: /^Nuova idea/ });
  await expect(primary).toHaveAttribute("aria-disabled", "true");
  // Tab walks forward through the whole page and reaches the field: no trap
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  const field = page.getByTestId("ds-barra-campo");
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press("Tab");
    if (await field.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(field).toBeFocused();
});

test("didascalie della galleria sotto i 40 caratteri", async ({ page }) => {
  await open(page);
  const captions = await page
    .locator("text=/BarAction · .*\\(#862\\)/")
    .allTextContents();
  expect(captions.length).toBe(3);
  for (const caption of captions) {
    expect(caption.trim().length, caption).toBeLessThan(40);
  }
});
