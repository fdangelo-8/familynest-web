import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { scanSource } from "../fixtures/i18n-scan";
import { stubShare, shareCalls } from "../fixtures/invito";
import {
  admin,
  button,
  invitations,
  isMobile,
  LAURA,
  openStep,
  signIn,
  visible,
  withCreator,
  withUser,
} from "../fixtures/primo-avvio";

// Rules of the first start that stay valid after A21 #554: guards, private
// answers, address values (#13 CA-2, CA-24; #14 CA-10, CA-12, CA-17, CA-24;
// #15 CA-23).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  permissions: ["clipboard-read", "clipboard-write"],
});

const PAGES = [
  "/onboarding/persone",
  "/onboarding/calendario",
  "/onboarding/invito",
  "/onboarding/pronto",
];

test("CA-i18n: nessun testo italiano scritto nei componenti e nelle pagine del primo avvio", () => {
  const found = ["src/components/onboarding", "src/app/onboarding"].flatMap(
    (dir) =>
      (readdirSync(dir, { recursive: true }) as string[])
        .filter((file) => /\.tsx?$/.test(file))
        .flatMap((file) =>
          scanSource(readFileSync(`${dir}/${file}`, "utf8")).map(
            (finding) => `${dir}/${file}:${finding.line} ${finding.text}`,
          ),
        ),
  );
  // The scanner does not know the `text` prop of the page error.
  const error = "src/components/onboarding/OnboardingError.tsx";
  if (/\btext="/.test(readFileSync(error, "utf8"))) {
    found.push(`${error} text="..."`);
  }
  expect(found.sort()).toEqual([]);
});

test("chi non ha un Nest torna al passo 1", async ({ page, baseURL }) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/onboarding$/);
    }
  });
});

test("le risposte sono private e gli indirizzi non hanno parametri", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    for (const path of PAGES) {
      const response = await page.goto(path);
      expect(response?.headers()["cache-control"] ?? "", path).toMatch(
        /private|no-store/,
      );
      expect(new URL(page.url()).search, path).toBe("");
    }
  });
});

test("un valore di «persona» non valido mostra il primo adulto, senza errori", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    for (const value of ["abc", "0", "99"]) {
      await openStep(
        page,
        `/onboarding/invito?persona=${value}`,
        "Invita Laura",
      );
      await expect(
        page.getByRole("alert").filter({ hasText: /\S/ }),
      ).toHaveCount(0);
    }
  });
});

test("copia non riuscita: avviso e nessun toast; nessuna richiesta verso terzi", async ({
  page,
  baseURL,
}) => {
  await stubShare(page);
  await page.addInitScript(() => {
    const denied = () =>
      Promise.reject(new DOMException("denied", "NotAllowedError"));
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: denied,
    });
    Object.defineProperty(navigator.clipboard, "write", {
      configurable: true,
      value: denied,
    });
  });
  await withCreator("couple", [LAURA], async ({ user, members }) => {
    const urls: string[] = [];
    page.on("request", (request) => urls.push(request.url()));
    await signIn(page, user, baseURL);
    await openStep(page, "/onboarding/invito", "Invita Laura");
    if (isMobile()) await button(page, "Manda il link a Laura").click();
    await button(page, "Copia il link").click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Non siamo riusciti a copiare il link. Riprova." })
        .filter(visible),
    ).toBeVisible();
    await expect(
      page.getByText("Link copiato. Mandalo a Laura dove preferisci."),
    ).toHaveCount(0);
    expect(await shareCalls(page)).toEqual([]);
    const [invite] = await invitations(members["Laura"]!);
    const allowed = new Set([
      new URL(page.url()).origin,
      new URL(process.env.NEXT_PUBLIC_SUPABASE_URL as string).origin,
    ]);
    const external = urls
      .filter((url) => /^https?:/.test(url))
      .filter((url) => !allowed.has(new URL(url).origin));
    expect(external).toEqual([]);
    expect(urls.filter((url) => url.includes(invite!.token))).toEqual([]);
  });
});

test("#13 CA-24: due tocchi su «Aggiungi» aggiungono un solo membro", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [], async ({ user, householdId }) => {
    await signIn(page, user, baseURL);
    await openStep(page, "/onboarding/persone", "Chi c'è nel tuo Nest?");
    await page
      .getByRole("button", { name: "Aggiungi una persona o un animale" })
      .filter(visible)
      .click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("textbox", { name: "Nome" }).fill("Laura");
    await sheet
      .getByRole("button", { name: "Aggiungi", exact: true })
      .dblclick();
    await expect(sheet).toHaveCount(0);
    const rows = await admin()
      .from("household_members")
      .select("id")
      .eq("household_id", householdId);
    expect(rows.data).toHaveLength(2);
  });
});
