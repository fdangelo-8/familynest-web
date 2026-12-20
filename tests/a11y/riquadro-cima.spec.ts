import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// B3 shared pieces (#812, for #562): the section #riquadri-benvenuto of the
// gallery, in the light and in the dark theme, with the notice in its normal,
// inactive and returned states.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

async function blocking(page: Page) {
  const results = await new AxeBuilder({ page })
    .include("#riquadri-benvenuto")
    .analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

for (const scheme of ["light", "dark"] as const) {
  test(`#812: riquadri di benvenuto senza violazioni, tema ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/design-system?riquadri-benvenuto=1");
    await expect(page.locator("#riquadri-benvenuto")).toBeVisible();
    expect(await blocking(page)).toEqual([]);
  });
}

test("#812: dopo una chiusura non salvata il riquadro tornato non ha violazioni", async ({
  page,
}) => {
  await page.goto("/design-system?riquadri-benvenuto=1");
  const notice = page.getByTestId("ds-notice-in-casa");
  await expect
    .poll(() =>
      notice
        .getByRole("button", { name: "Chiudi", exact: true })
        .evaluate((node) =>
          Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
        ),
    )
    .toBe(true);
  await notice.getByRole("button", { name: "Chiudi", exact: true }).click();
  await expect(
    page.getByTestId("ds-notice-errore").getByRole("alert"),
  ).toBeVisible();
  await expect(notice).toBeVisible();
  expect(await blocking(page)).toEqual([]);
});

test("#812: un solo livello di titolo per riquadro e nessun h1 nuovo", async ({
  page,
}) => {
  await page.goto("/design-system?riquadri-benvenuto=1");
  await expect(page.locator("main h1")).toHaveCount(1);
  const notice = page.getByTestId("ds-notice-sei-in");
  await expect(notice.getByRole("heading", { level: 2 })).toHaveCount(1);
});
