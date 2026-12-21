import { expect, test, type Page } from "@playwright/test";
import { INVITE_COOKIE_NAME } from "../../src/lib/invitations";
import { createLocalAdminClient } from "../fixtures/admin-locale";
import { recordAnswers, withNestA, type NestA } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Invitations expired for more than 30 days (#892, e2e criteria CA-6, CA-7 and
// CA-10; the others are pgTAP tests of the database). Every test builds its
// own Nest with throwaway users, deleted at the end. The dates are relative to
// now (LEZIONI). The administrative client (`createLocalAdminClient`, local
// database only, #938) only prepares what the app cannot do: dates in the past
// and the notices the database writes, and reads the result back.

test.skip(!throwawayConfigured(), throwawaySkipReason);
test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const DAY = 24 * 60 * 60 * 1000;
const SENTENCE = "Laura chiede un link nuovo: il suo invito è scaduto.";

/** Marco's Nest with Laura (adult without account) and the invitation expired `daysAgo` days ago. */
async function withLauraInvited(
  daysAgo: number,
  body: (ctx: { nest: NestA; lauraId: string; token: string }) => Promise<void>,
) {
  await withNestA(
    async (nest) => {
      const invited = await nest.marco.client.rpc("invite_adult", {
        p_name: "Laura",
        p_color: "glicine",
      });
      if (invited.error) throw new Error("Invito di prova non creato");
      const lauraId = invited.data as string;
      const now = Date.now();
      const admin = createLocalAdminClient();
      const { data, error } = await admin
        .from("invitations")
        .update({
          created_at: new Date(now - (daysAgo + 7) * DAY).toISOString(),
          expires_at: new Date(now - daysAgo * DAY).toISOString(),
        })
        .eq("member_id", lauraId)
        .eq("status", "pending")
        .select("token");
      if (error || data?.length !== 1) {
        throw new Error("Date dell'invito di prova non scritte");
      }
      await body({ nest, lauraId, token: data[0]!.token as string });
    },
    { laura: false, giorgia: "none" },
  );
}

/** Inserts an unread «chiede un link nuovo» notice for Marco, with Laura as actor. */
async function insertLinkRequest(
  nest: NestA,
  lauraId: string,
  recipientId: string = nest.ids["Marco"]!,
) {
  const { error } = await createLocalAdminClient()
    .from("notifications")
    .insert({
      household_id: nest.householdId,
      recipient_member_id: recipientId,
      kind: "invitation_link_requested",
      actor_member_id: lauraId,
    });
  if (error) throw new Error("Avviso di prova non inserito");
}

/** Another unread notice that «Manda di nuovo» must never touch. */
async function insertOtherNotice(nest: NestA, actorId: string) {
  const { error } = await createLocalAdminClient()
    .from("notifications")
    .insert({
      household_id: nest.householdId,
      recipient_member_id: nest.ids["Marco"]!,
      kind: "member_joined",
      actor_member_id: actorId,
    });
  if (error) throw new Error("Avviso di prova non inserito");
}

async function unreadOf(memberId: string): Promise<number> {
  const { count, error } = await createLocalAdminClient()
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_member_id", memberId)
    .is("read_at", null);
  if (error) throw new Error("Lettura degli avvisi di prova fallita");
  return count ?? 0;
}

async function setInviteCookie(page: Page, baseURL: string, token: string) {
  await page.context().addCookies([
    {
      name: INVITE_COOKIE_NAME,
      value: token,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

const inviteCookie = async (page: Page) =>
  (await page.context().cookies()).filter((c) => c.name === INVITE_COOKIE_NAME);

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const shown = (page: Page, text: string) =>
  page.getByText(text, { exact: true }).filter({ visible: true });

test.describe("invito scaduto da oltre 30 giorni", () => {
  test("CA-6: «link scaduto» non offre «Chiedi un link nuovo» e non nomina chi ha invitato", async ({
    page,
    baseURL,
  }) => {
    await withLauraInvited(31, async ({ token }) => {
      await setInviteCookie(page, baseURL as string, token);
      const answers = recordAnswers(page);

      await page.goto("/accesso/link-scaduto?tipo=invito");
      await expect(heading(page)).toBeVisible();

      await expect(
        shown(page, "Gli inviti valgono 7 giorni e per una persona sola."),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Chiedi un link nuovo" }),
      ).toHaveCount(0);
      await expect(page.getByText("Chiedi un link nuovo")).toHaveCount(0);
      await expect(
        page
          .getByRole("link", { name: "Ho già un account: entra" })
          .filter({ visible: true }),
      ).toBeVisible();

      // Neither the page nor any answer of the network names who invited.
      await expect(page.getByText("Marco")).toHaveCount(0);
      expect(await answers.text()).not.toContain("Marco");
      expect(answers.urls().length).toBeGreaterThan(0);
    });
  });

  test("CA-7: il link scaduto da 31 giorni cancella il cookie e mostra la pagina di un invito revocato", async ({
    page,
    baseURL,
  }) => {
    await withLauraInvited(31, async ({ nest, token }) => {
      // A revoked invitation of another adult, for the comparison.
      const other = await nest.marco.client.rpc("invite_adult", {
        p_name: "Giorgia",
        p_color: "peonia",
      });
      if (other.error) throw new Error("Invito di prova non creato");
      const admin = createLocalAdminClient();
      const { data, error } = await admin
        .from("invitations")
        .update({ status: "revoked" })
        .eq("member_id", other.data as string)
        .select("token");
      if (error || data?.length !== 1) {
        throw new Error("Invito di prova non revocato");
      }
      const revokedToken = data[0]!.token as string;

      await setInviteCookie(page, baseURL as string, revokedToken);
      await page.goto(`/invito/${revokedToken}`);
      await expect(heading(page)).toBeVisible();
      const revokedTitle = (await heading(page).innerText()).trim();
      expect(revokedTitle).not.toBe("");
      expect(await inviteCookie(page)).toHaveLength(0);

      // The same with the invitation expired for 31 days, with the cookie set.
      await setInviteCookie(page, baseURL as string, token);
      expect(await inviteCookie(page)).toHaveLength(1);
      await page.goto(`/invito/${token}`);
      await expect(heading(page)).toBeVisible();
      await expect(heading(page)).toHaveText(revokedTitle);
      expect(await inviteCookie(page)).toHaveLength(0);
    });
  });

  test("CA-10: «Manda di nuovo» apre il foglio e l'avviso di Laura passa tra i letti", async ({
    page,
    baseURL,
  }) => {
    await withLauraInvited(31, async ({ nest, lauraId }) => {
      const marcoId = nest.ids["Marco"]!;
      await insertLinkRequest(nest, lauraId);
      await insertOtherNotice(nest, lauraId);
      expect(await unreadOf(marcoId)).toBe(2);

      await nest.marco.signInContext(page.context(), baseURL as string);
      await page.goto("/nest");
      await expect(
        page.getByRole("link", { name: "Notifiche, 2 nuove" }),
      ).toBeVisible();

      await page
        .getByRole("button", { name: "Manda di nuovo l'invito a Laura" })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Manda l'invito a Laura" }),
      ).toBeVisible();
      await expect.poll(() => unreadOf(marcoId)).toBe(1);

      await page.reload();
      await expect(
        page.getByRole("link", { name: "Notifiche, 1 nuova" }),
      ).toBeVisible();

      await page.goto("/notifiche");
      const rows = page.locator("li.riga-notifica");
      const row = rows.filter({ hasText: "chiede un link nuovo" });
      await expect(row).toHaveCount(1);
      await expect(row.locator("p.riga-notifica__testo")).toHaveText(SENTENCE);
      await expect(row).not.toHaveClass(/is-nuova/);
      // The other notice is still new: only Laura's was read.
      await expect(page.locator("li.riga-notifica.is-nuova")).toHaveCount(1);
    });
  });

  test("CA-10 (stato vuoto): senza avvisi «Manda di nuovo» apre il foglio e la campanella resta senza numero", async ({
    page,
    baseURL,
  }) => {
    await withLauraInvited(31, async ({ nest }) => {
      await nest.marco.signInContext(page.context(), baseURL as string);
      await page.goto("/nest");
      await expect(
        page.getByRole("link", { name: "Notifiche", exact: true }),
      ).toBeVisible();

      await page
        .getByRole("button", { name: "Manda di nuovo l'invito a Laura" })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Manda l'invito a Laura" }),
      ).toBeVisible();
      expect(await unreadOf(nest.ids["Marco"]!)).toBe(0);

      await page.reload();
      await expect(
        page.getByRole("link", { name: "Notifiche", exact: true }),
      ).toBeVisible();
    });
  });

  test("CA-10 (isolamento): l'avviso di un altro Nest resta non letto", async ({
    page,
    baseURL,
  }) => {
    await withLauraInvited(31, async ({ nest, lauraId }) => {
      await insertLinkRequest(nest, lauraId);
      // Another Nest, with its own Marco and an invited adult called Giorgia.
      await withNestA(async (other) => {
        const otherMarco = other.ids["Marco"]!;
        await insertLinkRequest(other, other.ids["Giorgia"]!, otherMarco);
        expect(await unreadOf(otherMarco)).toBe(1);

        await nest.marco.signInContext(page.context(), baseURL as string);
        await page.goto("/nest");
        await page
          .getByRole("button", { name: "Manda di nuovo l'invito a Laura" })
          .click();
        await expect(
          page.getByRole("dialog", { name: "Manda l'invito a Laura" }),
        ).toBeVisible();
        await expect.poll(() => unreadOf(nest.ids["Marco"]!)).toBe(0);

        expect(await unreadOf(otherMarco)).toBe(1);
      });
    });
  });
});
