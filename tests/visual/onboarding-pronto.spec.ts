import { expect, test, type Page } from "@playwright/test";
import {
  admin,
  LAURA,
  signIn,
  visible,
  withCreator,
  type Creator,
  type MemberRow,
} from "../fixtures/primo-avvio";
import { heading, snap, snapBoth } from "./primo-avvio-helpers";

// First start, «Pronto» (A21 #554), at 390 and 1280 px, with reduced motion
// (the final state of the entrance).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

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

async function open(
  page: Page,
  { user }: Creator,
  baseURL: string | undefined,
) {
  await signIn(page, user, baseURL);
  await page.goto("/onboarding/pronto");
  await heading(page, "Casa Bianchi è pronta.");
}

test("con un invito", async ({ page, baseURL }) => {
  await withCreator("family_with_children", FAMILY, async (creator) => {
    const { error } = await admin().from("invitations").insert({
      household_id: creator.householdId,
      member_id: creator.members["Laura"]!,
      invited_by_member_id: creator.members["Marco"]!,
    });
    if (error) throw new Error("Invito di prova non creato");
    await open(page, creator, baseURL);
    await expect(
      page.getByText("Invito mandato a Laura").filter(visible),
    ).toBeVisible();
    await snapBoth(page, "normale");
  });
});

test("un solo fatto (Solo io)", async ({ page, baseURL }) => {
  await withCreator("single", [], async (creator) => {
    await open(page, creator, baseURL);
    await snap(page, "vuoto");
  });
});

test("dieci membri", async ({ page, baseURL }) => {
  await withCreator("family_with_children", TEN, async (creator) => {
    await open(page, creator, baseURL);
    await snap(page, "dieci-membri", true);
  });
});
