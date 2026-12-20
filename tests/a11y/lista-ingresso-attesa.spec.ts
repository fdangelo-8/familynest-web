import AxeBuilder from "@axe-core/playwright";
import { expect, test, type CDPSession, type Page } from "@playwright/test";

// Waiting step of the entry list (#853, PR #858): gallery example in the light
// and dark theme and with the browser text at 200%.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

const EXAMPLE = '[data-testid="ds-lista-ingresso-attesa"]';

async function blocking(page: Page) {
  const results = await new AxeBuilder({ page }).include(EXAMPLE).analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

async function open(page: Page, scheme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto("/design-system?riquadri-benvenuto=1");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(EXAMPLE)).toBeVisible();
}

for (const scheme of ["light", "dark"] as const) {
  test(`#853: passo in attesa senza violazioni, tema ${scheme}`, async ({
    page,
  }) => {
    await open(page, scheme);
    expect(await blocking(page)).toEqual([]);
  });
}

test("#853: il tondo è nascosto agli assistivi e l'etichetta si legge", async ({
  page,
}) => {
  await open(page, "light");
  const step = page.locator(`${EXAMPLE} .lista-ingresso__passo--attesa`);
  await expect(step.locator(".lista-ingresso__tondo")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  await expect(step).toContainText("Porta qui il tuo calendario");
  await expect(step).toContainText("Invito inviato");
  await expect(
    page
      .getByTestId("ds-lista-ingresso-attesa")
      .getByRole("region", { name: "Per cominciare" }),
  ).toBeVisible();
});

test("#853: testo al 200%, a capo, senza sovrapposizioni né scorrimento laterale", async ({
  page,
}) => {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await open(page, "light");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  const boxes = await page.evaluate((sel) => {
    const step = document.querySelector(
      `${sel} .lista-ingresso__passo--attesa`,
    );
    return [...(step?.children ?? [])].map((el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left, r: r.right, t: r.top, b: r.bottom };
    });
  }, EXAMPLE);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
      const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      expect(ox > 1 && oy > 1).toBe(false);
    }
  }
  expect(await blocking(page)).toEqual([]);
});
