import type { Page } from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import {
  createThrowawayUser,
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";
import {
  at,
  d,
  expect,
  expectAccessible,
  ev,
  NOW,
  h1,
  open,
  reopen,
  sec,
  test,
} from "../fixtures/oggi";

// Oggi (#30, #34 parte 2): lista di partenza e primo accesso di chi è stato
// invitato (CA-31 ... CA-34, CA-50, CA-51, CA-55). Every test builds its own
// throwaway Nest and users (deleted at the end); the starter list is open in
// these Nests. The list has four steps: «Collega il tuo calendario» is done
// when the administrator has an account linked (the fake provider: a row of
// `calendar_accounts` marked `is_fake`, which the real synchronisation ignores).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const GIULIA: MemberSpec = {
  name: "Giulia",
  kind: "adult",
  color: "pomodoro",
  account: true,
};
const BEA: MemberSpec = { name: "Bea", kind: "adult", color: "salvia" };
const LUCA: MemberSpec = { name: "Luca", kind: "adult", color: "cobalto" };

const SUMMARY = "La casa in una frase";

type Ctx = { nest: CasaNest; owner: ThrowawayUser };

async function withStarterNest(
  specs: MemberSpec[],
  body: (ctx: Ctx) => Promise<void>,
): Promise<void> {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  const { nest, cleanup } = await buildNest("Casa di Giulia", specs);
  try {
    await body({ nest, owner: nest.users["Giulia"]! });
  } finally {
    await cleanup();
  }
}

/** Invites a member of the Nest who has no account yet; returns the token. */
async function invite(
  { nest, owner }: Ctx,
  memberName: string,
  invitedBy = "Giulia",
): Promise<string> {
  const { data, error } = await owner.admin
    .from("invitations")
    .insert({
      household_id: nest.householdId,
      member_id: nest.members[memberName]!,
      invited_by_member_id: nest.members[invitedBy]!,
    })
    .select("token")
    .single();
  if (error || !data) throw new Error("Invito di prova non creato");
  return data.token as string;
}

/** Adds an adult without an account to the Nest, as the invitation of the real flow expects. */
async function addMember(
  { nest, owner }: Ctx,
  name: string,
  color: string,
): Promise<void> {
  const { data, error } = await owner.admin
    .from("household_members")
    .insert({
      household_id: nest.householdId,
      kind: "adult",
      name,
      color,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("Membro invitato non aggiunto");
  nest.members[name] = data.id as string;
}

/** The invited member creates an account and accepts the invitation (as in the real flow). */
async function accept(
  ctx: Ctx,
  memberName: string,
  token: string,
): Promise<ThrowawayUser> {
  const user = await createThrowawayUser(memberName);
  try {
    // The invited member keeps the colour it already has in the Nest.
    const { data: member, error: memberError } = await ctx.owner.admin
      .from("household_members")
      .select("color")
      .eq("id", ctx.nest.members[memberName]!)
      .single();
    if (memberError || !member) throw new Error("Colore del membro non letto");
    const { error } = await user.client.rpc("accept_invitation_with_color", {
      p_token: token,
      p_color: member.color,
    });
    if (error) throw new Error("Invito di prova non accettato");
  } catch (error) {
    await user.remove();
    throw error;
  }
  // The page signs in through the Nest: it only needs the user.
  ctx.nest.users[memberName] = user;
  return user;
}

const starter = (page: Page, title: string) => sec(page, title);

/**
 * Links a calendar of the fake provider to `memberName` (an adult with an
 * account), as the consent page of the fake would. Prepared with the
 * administrative key on purpose: the test is about what Oggi does with it.
 */
async function linkCalendar(
  ctx: Ctx,
  memberName = "Giulia",
  provider: "google" | "outlook" = "google",
): Promise<void> {
  const user = ctx.nest.users[memberName];
  const memberId = ctx.nest.members[memberName];
  if (!user || !memberId) throw new Error("Adulto di prova non trovato");
  const account = await user.admin
    .from("calendar_accounts")
    .insert({
      household_id: ctx.nest.householdId,
      member_id: memberId,
      provider,
      provider_account_id: "giulia-finto",
      email: "giulia.finto@example.test",
      credentials_ciphertext: `v1:${"A".repeat(40)}`,
      is_fake: true,
    })
    .select("id")
    .single();
  if (account.error || !account.data) {
    throw new Error("Account di prova non collegato");
  }
  const calendar = await user.admin.from("external_calendars").insert({
    household_id: ctx.nest.householdId,
    member_id: memberId,
    account_id: account.data.id,
    provider_calendar_id: "personale",
    name: "Personale",
    is_primary: true,
    is_enabled: true,
  });
  if (calendar.error) throw new Error("Calendario di prova non collegato");
}

async function addAndRemoveFirstItem(ctx: Ctx) {
  const { error } = await ctx.owner.client
    .from("shopping_items")
    .insert({ name: "Latte" });
  if (error) throw new Error("Cosa da prendere non aggiunta");
  const { error: removeError } = await ctx.owner.admin
    .from("shopping_items")
    .delete()
    .eq("household_id", ctx.nest.householdId);
  if (removeError) throw new Error("Cosa da prendere non tolta");
}

test.describe("lista di partenza", () => {
  test("CA-31 e CA-55: la lista dice «Quattro cose per partire bene» e «0 di 4», ha i quattro passi e «Porta qui il tuo calendario» è un link a /calendari-collegati", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA, BEA], async (ctx) => {
      await invite(ctx, "Bea");
      await open(page, baseURL, ctx.nest, "Giulia");
      const list = starter(page, "Quattro cose per partire bene");
      await expect(list).toBeVisible();
      await expect(list).toContainText("0 di 4");
      const steps = list.getByRole("listitem");
      await expect(steps).toHaveCount(4);
      await expect(steps.nth(0)).toContainText("Porta qui il tuo calendario");
      await expect(
        list.getByRole("link", {
          name: /^Porta qui il tuo calendario, da fare$/,
        }),
      ).toHaveAttribute("href", "/calendari-collegati");
      await expect(steps.nth(1)).toContainText(
        "Scrivi la prima cosa nella spesa",
      );
      await expect(
        list.getByRole("link", {
          name: /^Scrivi la prima cosa nella spesa .*, da fare$/,
        }),
      ).toHaveAttribute("href", "/casa/spesa");
      await expect(steps.nth(2)).toContainText(
        "Aggiungi un impegno di questa settimana",
      );
      await expect(steps.nth(3)).toContainText("Bea entra nel Nest");
      await expect(steps.nth(3)).toContainText("Invito inviato");
      await expect(list.getByRole("link", { name: /Bea entra/ })).toHaveCount(
        0,
      );
    });
  });

  test("CA-32: con la prima cosa aggiunta e tolta il passo è «fatto», non è più un link e la testa dice «1 di 4»", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA, BEA], async (ctx) => {
      await invite(ctx, "Bea");
      await addAndRemoveFirstItem(ctx);
      await open(page, baseURL, ctx.nest, "Giulia");
      const list = starter(page, "Quattro cose per partire bene");
      await expect(list).toContainText("1 di 4");
      await expect(
        list.getByRole("group", {
          name: "Scrivi la prima cosa nella spesa, fatto",
        }),
      ).toBeVisible();
      await expect(
        list.getByRole("link", { name: /Scrivi la prima cosa nella spesa/ }),
      ).toHaveCount(0);
      await expect(list).toContainText("Bea entra nel Nest");
    });
  });

  test("CA-33, #554 CA-35: «Solo io» ha «0 di 3» e nessun passo d'invito; con tutti i passi fatti la lista si chiude, resta per 24 ore con «3 di 3» e poi non c'è più", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA], async (ctx) => {
      await open(page, baseURL, ctx.nest, "Giulia");
      const list = starter(page, "Tre cose per partire bene");
      await expect(list).toContainText("0 di 3");
      await expect(list).not.toContainText("entra nel Nest");

      // With the calendar linked the step is done (CA-55).
      await linkCalendar(ctx);
      await reopen(page);
      const linked = starter(page, "Tre cose per partire bene");
      await expect(linked).toContainText("1 di 3");
      await expect(
        linked.getByRole("group", {
          name: /^Porta qui il tuo calendario .*, fatto$/,
        }),
      ).toBeVisible();

      const { error } = await ctx.owner.client
        .from("shopping_items")
        .insert({ name: "Latte" });
      if (error) throw new Error("Cosa da prendere non aggiunta");
      await ev(ctx.nest, "Giulia", {
        title: "Dentista",
        from: "17:00",
        to: "18:00",
      });
      await reopen(page);
      const done = starter(page, "Tre cose per partire bene");
      await expect(done).toContainText("3 di 3");
      await expect(done.getByRole("link")).toHaveCount(0);
      await expect(done).toContainText(
        /Tutto pronto\. Quest(a lista sparisce da sola|o riquadro sparisce da solo) domani\./,
      );
      // The database has been asked to close it.
      await expect
        .poll(async () => {
          const { data } = await ctx.owner.admin
            .from("households")
            .select("starter_list_completed_at")
            .eq("id", ctx.nest.householdId)
            .single();
          return data?.starter_list_completed_at ?? null;
        })
        .not.toBeNull();

      // Within the 24 hours it stays, complete.
      await reopen(page);
      await expect(starter(page, "Tre cose per partire bene")).toContainText(
        "3 di 3",
      );

      // Completed more than 24 hours before the clock of the page: gone.
      const { error: olderError } = await ctx.owner.admin
        .from("households")
        .update({
          starter_list_completed_at: new Date(
            NOW.getTime() - (24 * 60 + 1) * 60 * 1000,
          ).toISOString(),
        })
        .eq("id", ctx.nest.householdId);
      if (olderError) throw new Error("Data di chiusura di prova non scritta");
      await reopen(page);
      await expect(page.getByText("cose per partire bene")).toHaveCount(0);
    });
  });

  test("#554 CA-31, CA-33: con Outlook collegato e un invito in attesa «1 di 4», «Outlook collegato» e le righe da fare portano alle loro pagine", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA, BEA], async (ctx) => {
      await invite(ctx, "Bea");
      await linkCalendar(ctx, "Giulia", "outlook");
      await open(page, baseURL, ctx.nest, "Giulia");
      const list = starter(page, "Quattro cose per partire bene");
      await expect(list).toContainText("1 di 4");
      const steps = list.getByRole("listitem");
      await expect(steps).toHaveText([
        /Porta qui il tuo calendario.*Outlook collegato/,
        /Scrivi la prima cosa nella spesa.*Prova con «spesa: latte e pane»/,
        /Aggiungi un impegno di questa settimana/,
        /Bea entra nel Nest.*Si spunta da sola quando entra.*Invito inviato/,
      ]);
      await expect(
        list.getByRole("group", {
          name: /^Porta qui il tuo calendario .*, fatto$/,
        }),
      ).toBeVisible();

      await page.clock.resume();
      await list
        .getByRole("link", { name: /^Scrivi la prima cosa nella spesa/ })
        .click();
      await expect(page).toHaveURL(/\/casa\/spesa$/);
      await reopen(page);
      await starter(page, "Quattro cose per partire bene")
        .getByRole("link", { name: /^Aggiungi un impegno di questa settimana/ })
        .click();
      await expect(page).toHaveURL(/\/aggiungi$/);
    });
  });

  test("#554 CA-35: con le quattro righe fatte, invito accettato compreso, «4 di 4» per 24 ore e poi la lista non c'è più", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA], async (ctx) => {
      await addMember(ctx, "Bea", "salvia");
      const token = await invite(ctx, "Bea");
      const bea = await accept(ctx, "Bea", token);
      try {
        await linkCalendar(ctx);
        await addAndRemoveFirstItem(ctx);
        await ev(ctx.nest, "Giulia", {
          title: "Dentista",
          from: "17:00",
          to: "18:00",
        });
        const completedAt = async () => {
          const { data, error } = await ctx.owner.admin
            .from("households")
            .select("starter_list_completed_at")
            .eq("id", ctx.nest.householdId)
            .single();
          if (error) throw new Error("Data di chiusura non letta");
          return data.starter_list_completed_at as string | null;
        };
        expect(await completedAt()).toBeNull();

        await open(page, baseURL, ctx.nest, "Giulia");
        const title = "Quattro cose per partire bene";
        const list = starter(page, title);
        await expect(list).toContainText("4 di 4");
        await expect(list.getByRole("listitem")).toHaveCount(4);
        await expect(
          list.getByRole("group", { name: /^Bea entra nel Nest.*, fatto$/ }),
        ).toBeVisible();
        await expect(list).not.toContainText("Invito inviato");
        await expect(list.getByRole("link")).toHaveCount(0);
        await expect.poll(completedAt).not.toBeNull();

        const closedAgo = async (minutes: number) => {
          const { error } = await ctx.owner.admin
            .from("households")
            .update({
              starter_list_completed_at: new Date(
                NOW.getTime() - minutes * 60 * 1000,
              ).toISOString(),
            })
            .eq("id", ctx.nest.householdId);
          if (error) throw new Error("Data di chiusura di prova non scritta");
          await reopen(page);
        };
        await closedAgo(24 * 60 - 1);
        await expect(starter(page, title)).toContainText("4 di 4");
        await closedAgo(24 * 60 + 1);
        await expect(page.getByText("cose per partire bene")).toHaveCount(0);
      } finally {
        await bea.remove();
      }
    });
  });

  test("§7.3: «un impegno di questa settimana» conta dall'inizio della settimana: un impegno di lunedì, guardato giovedì, spunta il passo", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA], async (ctx) => {
      // Monday of the week of T (Tuesday): two days before Thursday.
      await ev(ctx.nest, "Giulia", {
        title: "Dentista",
        day: d(-1),
        from: "10:00",
        to: "11:00",
      });
      await open(page, baseURL, ctx.nest, "Giulia", {
        now: at(d(2), "15:52"),
      });
      const list = starter(page, "Tre cose per partire bene");
      await expect(list).toContainText("1 di 3");
      await expect(
        list.getByRole("group", {
          name: /^Aggiungi un impegno di questa settimana, fatto$/,
        }),
      ).toBeVisible();
      await expect(
        list.getByRole("link", { name: /Aggiungi un impegno/ }),
      ).toHaveCount(0);
    });
  });

  test("CA-50: con un invito scaduto la lista non ha il passo «Bea entra nel Nest» e dice «0 di 3»", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA, BEA], async (ctx) => {
      await invite(ctx, "Bea");
      const { error } = await ctx.owner.admin
        .from("invitations")
        .update({
          // Before the stopped clock of the page (last Tuesday), not only before now.
          expires_at: new Date(NOW.getTime() - 24 * 3600 * 1000).toISOString(),
        })
        .eq("household_id", ctx.nest.householdId);
      if (error) throw new Error("Scadenza dell'invito di prova non scritta");
      await open(page, baseURL, ctx.nest, "Giulia");
      const list = starter(page, "Tre cose per partire bene");
      await expect(list).toBeVisible();
      await expect(list).toContainText("0 di 3");
      await expect(list).not.toContainText("Bea entra nel Nest");
      await expect(list).not.toContainText("Invito inviato");
    });
  });
});

test.describe("primo accesso di chi è stato invitato", () => {
  test("CA-34: l'invitato vede «Eccoti, Bea» e «La casa in una frase» con «Da Giulia», «Sintesi» e «Mancano 4 cose dalla spesa.»; chi ha invitato no", async ({
    page,
    browser,
    baseURL,
  }) => {
    await withStarterNest([GIULIA], async (ctx) => {
      await ctx.nest.shopping("Giulia", ["Latte", "Pane", "Mele", "Uova"]);
      await addMember(ctx, "Bea", "salvia");
      const token = await invite(ctx, "Bea");
      const bea = await accept(ctx, "Bea", token);
      try {
        // #554 CA-34: even an invited adult who is an admin has no list.
        const { error: roleError } = await ctx.owner.admin
          .from("household_members")
          .update({ is_admin: true })
          .eq("household_id", ctx.nest.householdId)
          .eq("name", "Bea");
        if (roleError) throw new Error("Ruolo di prova non scritto");
        await open(page, baseURL, ctx.nest, "Bea", { lens: "io" });
        await expect(h1(page)).toContainText("Eccoti,");
        await expect(h1(page)).toContainText("Bea");
        const summary = sec(page, SUMMARY);
        await expect(summary).toBeVisible();
        await expect(summary).toContainText("Da Giulia");
        await expect(summary).toContainText("Sintesi");
        await expect(summary).toContainText("Mancano 4 cose dalla spesa.");
        await expect(
          summary.getByRole("link", { name: "Vedi la settimana" }),
        ).toHaveAttribute("href", "/calendario");
        await expect(page.getByText("cose per partire bene")).toHaveCount(0);

        // Who sent the invitation does not see the card.
        const other = await browser.newContext({
          baseURL,
          viewport: page.viewportSize() ?? undefined,
          locale: "it-IT",
          timezoneId: "Europe/Rome",
        });
        try {
          await ctx.nest.signInContext(other, baseURL, "Giulia");
          const owner = await other.newPage();
          await owner.goto("/oggi");
          await expect(h1(owner)).toBeVisible({ timeout: 20_000 });
          await expect(owner.locator('[aria-busy="true"]')).toHaveCount(0);
          await expect(sec(owner, SUMMARY)).toHaveCount(0);
          await expect(h1(owner)).not.toContainText("Eccoti");
        } finally {
          await other.close();
        }
      } finally {
        await bea.remove();
      }
    });
  });

  test("CA-51: in un Nest senza spesa e senza impegni la frase è quella di riserva", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA, BEA], async (ctx) => {
      const token = await invite(ctx, "Bea");
      const bea = await accept(ctx, "Bea", token);
      try {
        await open(page, baseURL, ctx.nest, "Bea", { lens: "io" });
        const summary = sec(page, SUMMARY);
        await expect(summary).toBeVisible();
        await expect(summary).toContainText("Da Giulia");
        await expect(summary).toContainText(
          "Per ora la casa è tranquilla: niente in programma e niente da comprare.",
        );
      } finally {
        await bea.remove();
      }
    });
  });

  test("CA-51: se chi ha invitato è uscito dal Nest la scheda ha «Sintesi» e non ha «Da …»", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA, LUCA, BEA], async (ctx) => {
      const token = await invite(ctx, "Bea", "Luca");
      const bea = await accept(ctx, "Bea", token);
      try {
        const { error } = await ctx.owner.admin
          .from("household_members")
          .delete()
          .eq("id", ctx.nest.members["Luca"]!);
        if (error) throw new Error("Membro di prova non tolto");
        await open(page, baseURL, ctx.nest, "Bea", { lens: "io" });
        const summary = sec(page, SUMMARY);
        await expect(summary).toBeVisible();
        await expect(summary).toContainText("Sintesi");
        await expect(summary).not.toContainText(/\bDa\b/);
      } finally {
        await bea.remove();
      }
    });
  });
});

test.describe("accessibilità", () => {
  test("CA-41: axe sulla lista di partenza", async ({ page, baseURL }) => {
    await withStarterNest([GIULIA, BEA], async (ctx) => {
      await invite(ctx, "Bea");
      await open(page, baseURL, ctx.nest, "Giulia");
      await expect(
        starter(page, "Quattro cose per partire bene"),
      ).toBeVisible();
      await expectAccessible(page, "lista di partenza");
    });
  });

  test("CA-41: axe sul primo accesso dell'invitato", async ({
    page,
    baseURL,
  }) => {
    await withStarterNest([GIULIA], async (ctx) => {
      await ctx.nest.shopping("Giulia", ["Latte", "Pane"]);
      await addMember(ctx, "Bea", "salvia");
      const token = await invite(ctx, "Bea");
      const bea = await accept(ctx, "Bea", token);
      try {
        await open(page, baseURL, ctx.nest, "Bea", { lens: "io" });
        await expect(sec(page, SUMMARY)).toBeVisible();
        await expectAccessible(page, "primo accesso");
      } finally {
        await bea.remove();
      }
    });
  });
});
