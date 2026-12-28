import { expect, test } from "@playwright/test";
import {
  LAURA,
  signIn,
  visible,
  withCreator,
  type MemberRow,
} from "../fixtures/primo-avvio";
import { heading, snap, snapBoth } from "./primo-avvio-helpers";

// First start, step 2 «Chi c'è nel tuo Nest?» (A21 #554), at 390 and 1280 px.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const TITLE = "Chi c'è nel tuo Nest?";
const PATH = "/onboarding/persone";

const FAMILY: MemberRow[] = [
  LAURA,
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
];

const TEN: MemberRow[] = [
  ...FAMILY,
  { name: "Nonna Rosa", kind: "adult", color: "lampone" },
  { name: "Zio Piero", kind: "adult", color: "ceruleo" },
  { name: "Emma", kind: "child", color: "peonia" },
  { name: "Fido", kind: "pet", color: "basilico" },
  { name: "Micio", kind: "pet", color: "cannella" },
];

test("famiglia e foglio «Aggiungi»", async ({ page, baseURL }) => {
  await withCreator("family_with_children", FAMILY, async ({ user }) => {
    await signIn(page, user, baseURL);
    await page.goto(PATH);
    await heading(page, TITLE);
    await snapBoth(page, "lista-con-membri");
    await page
      .getByRole("button", { name: "Aggiungi una persona o un animale" })
      .filter(visible)
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await snap(page, "foglio-aggiunta-vuoto");
  });
});

test("solo tu", async ({ page, baseURL }) => {
  await withCreator("single", [], async ({ user }) => {
    await signIn(page, user, baseURL);
    await page.goto(PATH);
    await heading(page, TITLE);
    await snap(page, "lista-vuota");
  });
});

test("dieci membri", async ({ page, baseURL }) => {
  await withCreator("family_with_children", TEN, async ({ user }) => {
    await signIn(page, user, baseURL);
    await page.goto(PATH);
    await heading(page, TITLE);
    await snap(page, "nest-al-completo", true);
  });
});
