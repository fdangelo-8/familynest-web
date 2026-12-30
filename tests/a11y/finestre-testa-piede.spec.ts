import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  childNest,
  editButton,
  editDialog,
  openChild,
} from "../fixtures/figlio-visuale";
import { openAs, withNestA } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1290 (PR #1295): windows with a fixed head and foot, in a short window
// (1280x600) with the text at 200%: axe, nothing sideways, X and foot buttons
// reachable, and every Tab stop visible (not hidden behind head or foot).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
  actionTimeout: 10_000,
});

test.skip(!throwawayConfigured(), throwawaySkipReason);
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "finestra: computer");
});

async function shortWindow(page: Page) {
  await page.setViewportSize({ width: 1280, height: 600 });
}

async function checkWindow(page: Page, dialog: Locator) {
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await waitForAnimationsToEnd(page);

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);

  const sideways = await dialog.evaluate((root) =>
    [root, ...root.querySelectorAll(".modale__corpo, .foglio__contenuto")]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.className),
  );
  expect(sideways).toEqual([]);

  await expect(
    dialog.getByRole("button", { name: "Chiudi", exact: true }),
  ).toBeInViewport({ ratio: 1 });

  // Walk the whole Tab ring of the dialog.
  const hidden: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(
        r.left + r.width / 2,
        r.top + r.height / 2,
      );
      const name = `${el.tagName} ${el.getAttribute("aria-label") ?? el.getAttribute("name") ?? el.id} ${(el.textContent ?? "").trim().slice(0, 30)}`;
      return {
        name: `${name} @${Math.round(r.top)}`,
        key: name,
        inside: !!el.closest('[role="dialog"]'),
        // A visually hidden radio or checkbox is seen through its label.
        visible:
          !!hit &&
          (el.contains(hit) ||
            !!(el as HTMLInputElement).labels?.[0]?.contains(hit) ||
            !!el.closest("label")?.contains(hit)),
      };
    });
    expect(stop.inside, `fuoco fuori dalla finestra: ${stop.name}`).toBe(true);
    if (!stop.visible) hidden.push(stop.name);
    seen.add(stop.key);
  }
  expect(seen.size).toBeGreaterThan(1);
  expect(hidden).toEqual([]);
}

test("#1290: «Modifica» di un figlio, finestra bassa e testo al 200%", async ({
  page,
}) => {
  await shortWindow(page);
  const nest = await childNest(page, "complete");
  try {
    await openChild(page, nest.childId);
    await editButton(page).click();
    const dialog = editDialog(page);
    await expect(dialog).toBeVisible();
    await checkWindow(page, dialog);
  } finally {
    await nest.user.remove();
  }
});

test("#1290: «Chi vuoi invitare?», finestra bassa e testo al 200%", async ({
  page,
  baseURL,
}) => {
  await shortWindow(page);
  await withNestA(async (nest) => {
    await openAs(page, nest.marco, baseURL);
    await page.getByRole("button", { name: "Invita una persona" }).click();
    const dialog = page
      .getByRole("dialog")
      .filter({ hasText: "Chi vuoi invitare?" });
    await expect(dialog).toBeVisible();
    await checkWindow(page, dialog);
  });
});

test("#1290: «Aggiungi un figlio o un animale», finestra bassa e testo al 200%", async ({
  page,
  baseURL,
}) => {
  await shortWindow(page);
  await withNestA(async (nest) => {
    await openAs(page, nest.marco, baseURL);
    await page
      .getByRole("button", { name: "Aggiungi un figlio o un animale" })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Aggiungi un figlio o un animale",
    });
    await expect(dialog).toBeVisible();
    await checkWindow(page, dialog);
  });
});
