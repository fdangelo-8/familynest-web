import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { SEED_HOME_A } from "../fixtures/invito";
import {
  BLOCKED_NOTE,
  LAST_ADULT_LEAVE_TEXT,
  LEAVE_NETWORK_ERROR,
  NORMAL_LEAVE_TEXT,
  controlActions,
  dialog,
  householdExists,
  leaveButton,
  openSettings,
  prefsOf,
  waitHydrated,
} from "../fixtures/impostazioni-ca";
import {
  IDS,
  adminClient,
  memberById,
  withMemberNest,
  withRita,
  yearsAgo,
} from "../fixtures/membro";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";

// «Esci da …» on /impostazioni (A18, #551): the leave dialog and its outcomes,
// moved here from the old page spec (#41, CA-24 ... CA-32). Seeded users only
// read; every test that writes uses a throwaway user, deleted at the end.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const NEST_A = "Casa D'Angelo";
const NEST_B = "Casa Bianchi";

const isMobile = () => test.info().project.name === "mobile";

function onlyMobile() {
  test.skip(!isMobile(), "Criterio valido solo a 390 px");
}

function needsUsers(...keys: Parameters<typeof usersConfigured>) {
  test.skip(!usersConfigured(...keys), skipReason(...keys));
}

function needsThrowaway() {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
}

async function signIn(
  page: Page,
  baseURL: string | undefined,
  key: "A" | "B" | "B2" | "C",
) {
  await signInAs(page.context(), baseURL as string, key);
}

/** A second browser session, signed in as the given throwaway user. */
async function newSession(
  page: Page,
  baseURL: string | undefined,
  user: ThrowawayUser,
) {
  const context = await page.context().browser()!.newContext({
    baseURL,
    locale: "it-IT",
    timezoneId: "Europe/Rome",
  });
  await user.signInContext(context, baseURL as string);
  return { context, page: await context.newPage() };
}

test.describe("esci dalla casa: dialogo", () => {
  async function checkCancelAndEscape(page: Page, nest: string) {
    const button = leaveButton(page, nest);
    await waitHydrated(button);
    await expect(button).toHaveAttribute("aria-haspopup", "dialog");

    await button.click();
    await expect(dialog(page)).toBeVisible();
    await expect(
      dialog(page).getByRole("button", { name: "Annulla", exact: true }),
    ).toBeFocused();
    await dialog(page).getByRole("button", { name: "Annulla" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(button).toBeFocused();
  }

  test("A, ultimo adulto con account, vede il dialogo che cancella la casa (anche 1280)", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signIn(page, baseURL, "A");
    await openSettings(page, NEST_A);
    await leaveButton(page, NEST_A).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toHaveAccessibleName(`Uscire da ${NEST_A}?`);
    await expect(dialog(page)).toHaveAccessibleDescription(
      LAST_ADULT_LEAVE_TEXT,
    );
    await expect(
      dialog(page).getByRole("button", { name: "Esci e cancella la casa" }),
    ).toBeVisible();
    await expect(
      dialog(page).getByRole("button", { name: "Annulla", exact: true }),
    ).toBeFocused();
    await dialog(page).getByRole("button", { name: "Annulla" }).click();
    await expect(dialog(page)).toHaveCount(0);

    await checkCancelAndEscape(page, NEST_A);

    expect(await memberById(IDS.marco)).not.toBeNull();
    expect(await householdExists(SEED_HOME_A)).toBe(true);
  });

  test("B2 vede il dialogo normale e annulla", async ({ page, baseURL }) => {
    onlyMobile();
    needsUsers("B2");
    await signIn(page, baseURL, "B2");
    await openSettings(page, NEST_B);
    await leaveButton(page, NEST_B).click();
    await expect(dialog(page)).toHaveAccessibleName(`Uscire da ${NEST_B}?`);
    await expect(dialog(page)).toHaveAccessibleDescription(NORMAL_LEAVE_TEXT);
    await expect(
      dialog(page).getByRole("button", { name: "Esci dalla casa" }),
    ).toBeVisible();
    await dialog(page).getByRole("button", { name: "Annulla" }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await memberById(IDS.paolo)).not.toBeNull();
  });

  test("B, unica amministratrice con un altro adulto con account, non può uscire e legge la nota", async ({
    page,
    baseURL,
  }) => {
    onlyMobile();
    needsUsers("B");
    await signIn(page, baseURL, "B");
    await openSettings(page, NEST_B);
    const button = leaveButton(page, NEST_B);
    await expect(button).toBeDisabled();
    await expect(page.getByText(BLOCKED_NOTE, { exact: true })).toBeVisible();
    await expect(button).toHaveAccessibleDescription(BLOCKED_NOTE);
    await expect(dialog(page)).toHaveCount(0);
    expect(await memberById(IDS.giulia)).not.toBeNull();
    expect(await memberById(IDS.paolo)).not.toBeNull();
  });
});

test.describe("esci dalla casa: conferma", () => {
  test("caso a: U esce, arriva a /onboarding e il database fa il resto", async ({
    page,
    baseURL,
  }) => {
    onlyMobile();
    needsThrowaway();
    await withRita(
      async ({ user, nest, householdId, adminMemberId, ritaId, u2 }) => {
        const promoted = await user.client
          .from("household_members")
          .update({ is_admin: true })
          .eq("id", ritaId);
        expect(promoted.error).toBeNull();
        expect((await memberById(ritaId))?.is_admin).toBe(true);
        for (const [title, isPrivate] of [
          ["Solo io di prova", true],
          ["Per tutti di prova", false],
        ] as const) {
          const { error } = await user.client
            .from("todos")
            .insert({ title, is_private: isPrivate });
          expect(error).toBeNull();
        }

        await user.signInContext(page.context(), baseURL as string);
        await openSettings(page, nest);
        await leaveButton(page, nest).click();
        await expect(dialog(page)).toHaveAccessibleDescription(
          NORMAL_LEAVE_TEXT,
        );
        await dialog(page)
          .getByRole("button", { name: "Esci dalla casa" })
          .click();
        await expect(page).toHaveURL(/\/onboarding/);
        await page.goBack();
        await expect(page).not.toHaveURL(/\/impostazioni/);

        expect(await memberById(adminMemberId)).toBeNull();
        expect(await householdExists(householdId)).toBe(true);
        const { data: todos, error } = await adminClient()
          .from("todos")
          .select("title, created_by_member_id")
          .eq("household_id", householdId);
        expect(error).toBeNull();
        expect(todos).toEqual([
          { title: "Per tutti di prova", created_by_member_id: null },
        ]);

        const other = await newSession(page, baseURL, u2);
        try {
          await openSettings(other.page, nest);
          await expect(other.page.getByRole("main")).toContainText(
            "1 persona adulta",
          );
        } finally {
          await other.context.close();
        }
      },
    );
  });

  test("caso b: U, unico amministratore con Rita che ha un account, non può uscire", async ({
    page,
    baseURL,
  }) => {
    onlyMobile();
    needsThrowaway();
    await withRita(
      async ({ user, nest, adminMemberId, ritaId }) => {
        await user.signInContext(page.context(), baseURL as string);
        await openSettings(page, nest);
        const button = leaveButton(page, nest);
        await expect(button).toBeDisabled();
        await expect(
          page.getByText(BLOCKED_NOTE, { exact: true }),
        ).toBeVisible();
        await expect(button).toHaveAccessibleDescription(BLOCKED_NOTE);
        await expect(dialog(page)).toHaveCount(0);
        expect(await memberById(adminMemberId)).not.toBeNull();
        expect((await memberById(ritaId))?.is_admin).toBe(false);
      },
      { notCouple: true },
    );
  });

  test("caso c: l'ultimo adulto con account cancella la casa con tutti i dati", async ({
    page,
    baseURL,
  }) => {
    onlyMobile();
    needsThrowaway();
    await withMemberNest(
      async ({ user, nest, householdId, adminMemberId, addAdult, invite }) => {
        const admin = adminClient();
        const { data: leo, error: leoError } = await admin
          .from("household_members")
          .insert({
            household_id: householdId,
            kind: "child",
            name: "Leo",
            color: "salvia",
            birth_date: yearsAgo(5),
          })
          .select("id")
          .single();
        expect(leoError).toBeNull();
        const lauraId = await addAdult("Laura", "glicine");
        const invitation = await invite(lauraId);
        const saved = await user.client.rpc("set_notification_preference", {
          p_preference: "events",
          p_enabled: false,
        });
        expect(saved.error).toBeNull();
        const item = await user.client
          .from("shopping_items")
          .insert({ name: "Latte di prova" });
        expect(item.error).toBeNull();

        await user.signInContext(page.context(), baseURL as string);
        await openSettings(page, nest);
        await leaveButton(page, nest).click();
        await expect(dialog(page)).toHaveAccessibleDescription(
          LAST_ADULT_LEAVE_TEXT,
        );
        await dialog(page)
          .getByRole("button", { name: "Esci e cancella la casa" })
          .click();
        await expect(page).toHaveURL(/\/onboarding/);

        expect(await householdExists(householdId)).toBe(false);
        for (const id of [adminMemberId, lauraId, leo!.id as string]) {
          expect(
            await memberById(id),
            `Il membro ${id} non deve esserci`,
          ).toBeNull();
        }
        expect(await prefsOf(adminMemberId)).toBeNull();
        const invitations = await admin
          .from("invitations")
          .select("id")
          .eq("id", invitation.id);
        expect(invitations.data).toEqual([]);
        const shopping = await admin
          .from("shopping_items")
          .select("id")
          .eq("household_id", householdId);
        expect(shopping.data).toEqual([]);

        const anon = createClient(
          supabaseUrl as string,
          publishableKey as string,
          { auth: { persistSession: false } },
        );
        const preview = await anon.rpc("invitation_preview", {
          p_token: invitation.token,
        });
        expect(preview.error).toBeNull();
        expect((preview.data as { status: string }[])[0]?.status).toBe(
          "invalid",
        );
      },
    );
  });

  test("errore: se la richiesta di uscita cade il dialogo resta aperto con l'avviso", async ({
    page,
    baseURL,
  }) => {
    onlyMobile();
    needsThrowaway();
    await withMemberNest(async ({ user, nest, householdId, adminMemberId }) => {
      await user.signInContext(page.context(), baseURL as string);
      const actions = await controlActions(page, { abort: true });
      await openSettings(page, nest);
      await leaveButton(page, nest).click();
      await dialog(page)
        .getByRole("button", { name: "Esci e cancella la casa" })
        .click();
      await expect(page.getByTestId("dialogo-errore")).toHaveText(
        LEAVE_NETWORK_ERROR,
      );
      await expect(dialog(page)).toBeVisible();
      await expect(page).toHaveURL(/\/impostazioni$/);
      expect(actions.count).toBe(1);
      expect(await memberById(adminMemberId)).not.toBeNull();
      expect(await householdExists(householdId)).toBe(true);
    });
  });

  test("due tocchi su «Esci e cancella la casa» mandano una sola richiesta", async ({
    page,
    baseURL,
  }) => {
    onlyMobile();
    needsThrowaway();
    await withMemberNest(async ({ user, nest }) => {
      await user.signInContext(page.context(), baseURL as string);
      const actions = await controlActions(page, { delayMs: 2000 });
      await openSettings(page, nest);
      await leaveButton(page, nest).click();
      const confirm = dialog(page).getByRole("button", {
        name: "Esci e cancella la casa",
      });
      await confirm.click();
      await expect(confirm).toHaveAttribute("aria-busy", "true");
      // The second tap lands on a button that is inactive: it must do nothing.
      await confirm.click({ force: true });
      await expect(page).toHaveURL(/\/onboarding/);
      expect(actions.count).toBe(1);
    });
  });

  test("se Rita è già stata tolta da un'altra scheda, uscire vale come riuscito", async ({
    page,
    baseURL,
  }) => {
    onlyMobile();
    needsThrowaway();
    await withRita(
      async ({ user, nest, ritaId, u2 }) => {
        await u2.signInContext(page.context(), baseURL as string);
        await openSettings(page, nest);
        await leaveButton(page, nest).click();
        await expect(dialog(page)).toBeVisible();

        // Meanwhile U removes Rita from the Nest.
        const removed = await user.client
          .from("household_members")
          .delete()
          .eq("id", ritaId);
        expect(removed.error).toBeNull();
        expect(await memberById(ritaId)).toBeNull();

        await dialog(page)
          .getByRole("button", { name: "Esci dalla casa" })
          .click();
        await expect(page).toHaveURL(/\/onboarding/);
      },
      { notCouple: true },
    );
  });
});
