import { expect, test, type Page } from "@playwright/test";
import { buildNest, type MemberSpec } from "../fixtures/casa";
import { createEvent } from "../fixtures/calendario";
import { waitHydrated } from "../fixtures/esplora";
import { open, reopen } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Prova temporanea di #537: da togliere prima della PR.
test.describe.configure({ retries: 0 });
test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
];
const NOW = new Date("2021-06-09T13:52:00Z");
const PATH = "/calendario?settimana=2021-06-07";

test("diagnosi: scenari della settimana", async ({ page, baseURL }) => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(420_000);
  expect.configure({ timeout: 6000 });
  const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
  const report: string[] = [];
  const attempt = async (name: string, run: () => Promise<void>) => {
    const started = Date.now();
    try {
      await run();
      report.push(`OK   ${name} (${Date.now() - started} ms)`);
    } catch (error) {
      report.push(
        `FAIL ${name} (${Date.now() - started} ms): ${String(error).slice(0, 400).replace(/\s+/g, " ")}`,
      );
    }
  };
  const filter = (p: Page) => p.getByRole("group", { name: "Chi vedi" });
  try {
    await createEvent(nest, "Marco", {
      title: "Semplice",
      day: "2021-06-07",
      from: "10:00",
      to: "11:00",
    });
    await createEvent(nest, "Marco", {
      title: "Con viaggio",
      day: "2021-06-09",
      from: "17:00",
      to: "18:30",
      participants: ["Sofia"],
      escort: "Laura",
      pickup: "Marco",
    });
    await open(page, baseURL, nest, { who: "Marco", path: PATH, now: NOW });
    await attempt("hydrated", async () => {
      await waitHydrated(filter(page));
    });
    await attempt("click Laura", async () => {
      await filter(page)
        .getByRole("button", { name: "Laura", exact: true })
        .click();
      await expect(page.getByTestId("descrizione-filtro")).toHaveText(
        "Solo Laura, in elenco",
      );
    });
    await attempt("click Tutti", async () => {
      await filter(page)
        .getByRole("button", { name: "Tutti", exact: true })
        .click();
      await expect(page.getByTestId("descrizione-filtro")).toHaveText(
        "Tutti e quattro, in elenco",
      );
    });
    await attempt("apri lunedì", async () => {
      await page.getByRole("button", { name: /Lunedì 7/ }).click();
      await expect(page.getByText("Semplice")).toBeVisible();
    });
    await attempt("corsie", async () => {
      await page.getByRole("button", { name: "Vedi a corsie" }).click();
      await expect(page.getByRole("table")).toBeVisible();
    });
    await attempt("settimana successiva", async () => {
      await page.getByRole("button", { name: "Settimana successiva" }).click();
      await expect(page).toHaveURL(/settimana=2021-06-14/);
    });
    await attempt("link Mese", async () => {
      await page
        .getByRole("group", { name: "Vista del calendario" })
        .getByRole("link", { name: "Mese" })
        .click();
      await expect(page).toHaveURL(/\/calendario\/mese/);
    });
    await attempt("reopen messaggio", async () => {
      await reopen(page, "/calendario/messaggio?settimana=2021-06-07");
      await expect(page.getByTestId("messaggio-testo")).toContainText(
        "La settimana di Casa Bianchi",
      );
    });
    await attempt("sheet Che cosa mettere", async () => {
      await page.getByRole("button", { name: /Che cosa mettere/ }).click();
      const sheet = page.getByRole("dialog", { name: "Che cosa mettere" });
      await expect(sheet).toBeVisible();
      await sheet
        .getByRole("switch", { name: "Chi porta e chi riprende" })
        .click();
      await sheet.getByRole("button", { name: "Fatto" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
    await attempt("sheet Quale settimana", async () => {
      await page.getByRole("button", { name: /Quale settimana/ }).click();
      await page
        .getByRole("dialog", { name: "Quale settimana" })
        .getByRole("radio", { name: /La prossima/ })
        .click();
      await expect(page).toHaveURL(/settimana=2021-06-14/);
    });
    await attempt("copia", async () => {
      await page.getByRole("button", { name: "Copia" }).click();
      await expect(
        page.getByText(/Copiato|Non riusciamo a copiare/),
      ).toBeVisible();
    });
  } finally {
    console.log("RAPPORTO\n" + report.join("\n"));
    await cleanup();
  }
});
