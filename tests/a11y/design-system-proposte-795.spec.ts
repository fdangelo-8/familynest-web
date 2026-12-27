import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { setAspetto } from "../fixtures/tema";

// B6 shared pieces (#795, PR #950): section #proposte of the gallery, in the
// light and dark theme: axe, tap areas and keyboard order.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

async function blocking(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).include("#proposte").analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

for (const mode of ["chiaro", "scuro"] as const) {
  test(`#795: sezione Proposte senza violazioni (${mode})`, async ({
    page,
  }) => {
    await page.goto("/design-system");
    if (mode === "scuro") await setAspetto(page, "scuro");
    await expect(page.locator("#proposte")).toBeVisible();
    expect(await blocking(page)).toEqual([]);
  });
}

test("#795: tastiera, nomi e aree di tocco dei pezzi", async ({ page }) => {
  await page.goto("/design-system");
  const section = page.locator("#proposte");

  // The vote keeps its name while its state changes (aria-pressed says it).
  const live = page.getByTestId("ds-voto-vivo").getByRole("button");
  await live.scrollIntoViewIfNeeded();
  await live.focus();
  await expect(live).toBeFocused();
  await expect(live).toHaveAttribute("aria-pressed", "false");
  const name = await live.getAttribute("aria-label");
  expect(name).toMatch(/^214 voti\. Vota «La spesa divisa per negozio»$/);
  await page.keyboard.press("Space");
  await expect(live).toHaveAttribute("aria-pressed", "true");
  expect(await live.getAttribute("aria-label")).toMatch(/^215 voti\. /);

  // Disabled votes keep their name and are skipped by the keyboard.
  const disabled = section.getByRole("button", { name: /Vota «La lista/ });
  await expect(disabled).toBeDisabled();

  // Steps: list named by its heading, pending steps announced.
  const steps = page
    .getByTestId("ds-tappe")
    .getByRole("list", { name: "A che punto è" });
  await expect(steps.getByRole("listitem")).toHaveCount(4);
  await expect(steps).toContainText("non ancora");

  // Answers: group with a name, pressed state on the chosen one.
  const group = page
    .getByTestId("ds-prova-data")
    .getByRole("group", { name: "Com'è andata la prova" });
  await expect(
    group.getByRole("button", { name: "Va bene così" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("ds-prova").getByRole("note")).toContainText(
    "Anteprima.",
  );

  // Tap area at least 44 px high for every enabled control of the section.
  const small = await section
    .locator("button:not([disabled]), a")
    .evaluateAll((els) =>
      els
        .map((el) => {
          const r = el.getBoundingClientRect();
          const before = getComputedStyle(el, "::before");
          const extra =
            before.position === "absolute" ? parseFloat(before.height) : 0;
          return {
            label: (el.textContent ?? "").trim(),
            h: Math.max(r.height, extra || 0),
          };
        })
        .filter((x) => x.h < 44),
    );
  expect(small).toEqual([]);
});
