import { expect, test } from "@playwright/test";
import {
  button,
  LAURA,
  signIn,
  visible,
  withCreator,
} from "../fixtures/primo-avvio";
import { heading, snap, snapBoth } from "./primo-avvio-helpers";
import { statusMessages } from "../fixtures/status";

// First start, step 4 «Invita …» (A21 #554), at 390 and 1280 px.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test("pagina, foglio del messaggio e link copiato", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/onboarding/invito");
    await heading(page, "Invita Laura");
    await page.waitForLoadState("networkidle");
    await snapBoth(page, "normale");
    await button(page, "Manda il link a Laura").click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("textbox")).toBeFocused();
    await snapBoth(page, "foglio-messaggio");
    await sheet.getByRole("button", { name: "Copia il link" }).click();
    await expect(
      statusMessages(page).filter({ hasText: "Link copiato" }).filter(visible),
    ).toBeVisible();
    // The page moves on to «Continua» only when the sheet has closed.
    await expect(sheet).toHaveCount(0);
    await expect(button(page, "Continua")).toBeVisible();
    await snap(page, "link-copiato");
  });
});
