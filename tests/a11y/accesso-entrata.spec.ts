import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";

// Accessibility of the entrance of /accesso on the phone (#1254): axe when it
// is over, and the keyboard while it is still running. The computer has no
// entrance: its page is covered by `accesso-password.spec.ts`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "mobile", "l'entrata è del telefono");
});

const html = (page: Page) => page.locator("html");
const running = (page: Page) =>
  expect(html(page)).toHaveAttribute("data-entrata", "");
const over = (page: Page) =>
  expect(html(page)).not.toHaveAttribute("data-entrata", /.*/, {
    timeout: 10_000,
  });

async function expectNoSerious(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
    `axe: ${label}`,
  ).toEqual([]);
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`/accesso entrata finita (${reducedMotion}, ${colorScheme}): axe e un solo h1`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion, colorScheme });
      await page.goto("/accesso");
      await expect(page.locator("h1:visible")).toHaveCount(1);
      await over(page);
      await waitForAnimationsToEnd(page);
      await expectNoSerious(page, `${reducedMotion} ${colorScheme}`);
    });
  }
}

test("/accesso: Tab durante l'entrata la chiude, il fuoco parte dalla mail, si vede e non resta chiuso", async ({
  page,
}) => {
  await page.goto("/accesso");
  await expect(page.locator("h1:visible")).toHaveCount(1);
  await running(page);
  const mail = page.getByLabel("La tua mail");
  // The form is read-only until the scripts take over
  await expect(mail).toBeEditable({ timeout: 2000 });
  await running(page);

  await page.keyboard.press("Tab");
  // Well before the 3 s of the whole entrance: the key ended it.
  await expect(html(page)).not.toHaveAttribute("data-entrata", /.*/, {
    timeout: 100,
  });
  await expect(mail).toBeFocused();
  await expect(mail).toBeInViewport();
  const ring = await mail.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(ring).not.toBe("none");

  // The order goes on from top to bottom and leaves the form: no trap.
  for (const target of [
    page.getByLabel("Password", { exact: true }),
    page.getByRole("button", { name: "Mostra la password" }),
    page.getByRole("checkbox", { name: "Questo telefono non è solo mio" }),
    page.getByRole("link", { name: "Password dimenticata?" }),
    page.getByRole("button", { name: "Entra", exact: true }),
    page.getByRole("button", { name: "Continua con Apple" }),
    page.getByRole("button", { name: "Continua con Google" }),
    page.getByRole("link", { name: "Crea un account" }),
    page.getByRole("link", { name: "Apri il link che ti hanno mandato" }),
    page.getByRole("link", { name: "Termini d'uso" }),
    page.getByRole("link", { name: "Informativa sulla privacy" }),
  ]) {
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
  }
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("link", { name: "Termini d'uso" })).toBeFocused();
});

test("/accesso: durante l'entrata la frase e i campi sono già per lo screen reader", async ({
  page,
}) => {
  await page.goto("/accesso");
  await running(page);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /La casa,\s*in un posto solo/,
    }),
  ).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: "La tua mail" })).toHaveCount(
    1,
  );
  await expect(page.locator("[inert], [aria-hidden='true'] input")).toHaveCount(
    0,
  );
  await running(page);
});
