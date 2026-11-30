import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { hasTestUser, signInAs } from "../fixtures/visual-login";

// A16 · Spazi (#549), CA-15: un solo h1 e nessuna violazione serious o
// critical a 390 e a 1280 px (i due progetti di Playwright).

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAs(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

test("CA-15: /spazi, un solo h1 e axe senza violazioni gravi", async ({
  page,
}) => {
  await page.goto("/spazi");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  const results = await new AxeBuilder({ page })
    .options({ runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })
    .analyze();
  expect(
    results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
});
