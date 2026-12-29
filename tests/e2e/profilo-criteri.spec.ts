import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { signInAs } from "../fixtures/auth";
import { describeFindings, scanRepo } from "../fixtures/i18n-scan";
import {
  PATH,
  deleteButton,
  deleteDialog,
  h1,
  mainOf,
  needsThrowaway,
  needsUsers,
  openProfile,
  signOutButton,
  signOutDialog,
  withMemberNest,
} from "../fixtures/profilo";
import { statusMessages } from "../fixtures/status";

// A17 (#550): the criteria that the other profilo-* specs cover under other
// names (CA-15 ... CA-18, CA-21) or only with a general rule (CA-i18n). Each
// test here is the one named after its criterion, so the suite can be read
// criterion by criterion.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome", acceptDownloads: true });

const SEVERE = ["serious", "critical"];

test.describe("impostazioni e uscita", () => {
  test("CA-15: «Calendari collegati» porta a /calendari-collegati", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await openProfile(page);
    await mainOf(page)
      .getByRole("link", { name: /^Calendari collegati/ })
      .click();
    await expect(page).toHaveURL(/\/calendari-collegati$/);
  });

  test("CA-16: «Esporta i miei dati» manda una sola POST /profilo/dati, ha aria-busy e poi compare l'avviso", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await openProfile(page);

    let posts = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/profilo/dati"
      ) {
        posts += 1;
      }
    });
    // The answer is held, so the row stays busy while it is tapped again.
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/profilo/dati", async (route) => {
      await gate;
      await route.continue();
    });

    const row = page.getByRole("button", { name: /^Esporta i miei dati/ });
    const download = page.waitForEvent("download");
    await row.click();
    await expect(row).toHaveAttribute("aria-busy", "true");
    await row.dblclick();
    await row.click();
    release();
    await download;
    await expect(statusMessages(page)).toContainText(
      "Dati scaricati: trovi il file tra i download.",
    );
    await expect(row).not.toHaveAttribute("aria-busy", "true");
    expect(posts).toBe(1);
  });

  test("CA-17: «Esci» con conferma porta a /accesso e cancella i dati locali dell'app", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const key = `familynest:recent-searches:${user.id}`;
      await page.evaluate(
        (storageKey) =>
          window.localStorage.setItem(storageKey, JSON.stringify(["pizza"])),
        key,
      );
      expect(
        await page.evaluate((k) => window.localStorage.getItem(k), key),
      ).not.toBeNull();

      await signOutButton(page).click();
      const dialog = signOutDialog(page);
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Esci", exact: true }).click();

      await expect(page).toHaveURL(/\/accesso/);
      const left = await page.evaluate(() =>
        Object.keys(window.localStorage).filter((k) =>
          k.startsWith("familynest:"),
        ),
      );
      expect(left).toEqual([]);
    });
  });

  test("CA-18: «Elimina l'account» apre la conferma con le conseguenze e «Annulla» la chiude senza cambiare nulla", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await openProfile(page);
    await deleteButton(page).click();
    const dialog = deleteDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription(
      "Perderai impegni, liste e impostazioni. Non si può annullare.",
    );
    await dialog.getByRole("button", { name: "Annulla", exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(h1(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  });
});

test.describe("accessibilità e testi", () => {
  test("CA-21: un solo h1 visibile e nessuna violazione serious o critical, anche con il foglio del nome aperto", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await openProfile(page);
    await expect(page.locator("h1:visible")).toHaveCount(1);

    const violations = async () => {
      // The window of the computer fades in: axe would measure the contrast of
      // half transparent text.
      await waitForAnimationsToEnd(page);
      return (await new AxeBuilder({ page }).analyze()).violations
        .filter((v) => SEVERE.includes(v.impact ?? ""))
        .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }));
    };
    expect(await violations()).toEqual([]);

    await page
      .getByRole("button", { name: "Modifica Nome", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Il tuo nome" }),
    ).toBeVisible();
    await expect(page.locator("h1:visible")).toHaveCount(1);
    expect(await violations()).toEqual([]);
  });

  test("CA-i18n: i testi dell'area profilo stanno in messages/it.ts, nessun testo nei componenti", () => {
    const findings = scanRepo(process.cwd()).filter(
      (finding) =>
        finding.file.includes("components/profilo") ||
        finding.file.includes("app/(app)/profilo"),
    );
    expect(describeFindings(findings)).toEqual([]);
  });
});
