import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { signInAs } from "../fixtures/auth";
import { withFigli } from "../fixtures/figlio";
import { SEED_HOME_B } from "../fixtures/invito";
import {
  DATA_NETWORK_ERROR,
  DATA_SERVER_ERROR,
  MY_TITLES,
  UUID,
  alertWith,
  breakRoute,
  createEventAs,
  addShoppingAs,
  downloadData,
  needsThrowaway,
  needsUsers,
  openProfile,
  romeToday,
  rowOf,
  savedDigestTime,
  withMemberNest,
  withRita,
  seedMine,
} from "../fixtures/profilo";
import { statusMessages } from "../fixtures/status";

// "Il tuo profilo" (#38): the file «I tuoi dati» (CA-25 ... CA-30) and the two
// parts added by the coordinator on 04/11: the notification preferences and
// the space notices of the person, and only of the person.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.describe("file «I tuoi dati»", () => {
  test("CA-25: il file ha il nome con la data di Roma, la mail, il Nest e tutto quello che ho inserito", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async (ctx) => {
      await seedMine(ctx, MY_TITLES);
      await ctx.user.signInContext(page.context(), baseURL as string);
      await openProfile(page);

      const file = await downloadData(page);
      expect(file.name).toBe(`familynest-i-tuoi-dati-${romeToday()}.json`);
      expect(file.json.account.mail).toBe(ctx.user.email);
      expect(file.json.nest.nome).toBe("Casa di Ilaria");
      const titles = file.json.impegni.map((e) => e.titolo);
      expect(titles).toContain(MY_TITLES.shared);
      expect(titles).toContain(MY_TITLES.private);
      expect(file.json.da_fare.map((t) => t.titolo)).toContain(MY_TITLES.todo);
      expect(file.json.scadenze.map((d) => d.titolo)).toContain(
        MY_TITLES.deadline,
      );
      expect(file.json.spesa.map((s) => s.nome)).toContain(MY_TITLES.shopping);
      expect(file.json.spazi_fissati.map((s) => s.spazio)).toContain("meals");

      // The success toast.
      await expect(
        statusMessages(page).filter({
          hasText: "Dati scaricati: trovi il file tra i download.",
        }),
      ).toBeVisible();
    });
  });

  test("CA-52 (#32): il file ha le idee regalo aggiunte da chi scarica, mai quelle degli altri né i nomi di chi regala", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      const ugo = ctx.nest.users["Ugo"]!;
      const vera = ctx.nest.users["Vera"]!;
      const add = async (
        user: typeof ugo,
        args: Record<string, string>,
      ): Promise<string> => {
        const { data, error } = await user.client.rpc("add_wishlist_item", {
          p_member_id: ctx.mia,
          p_title: args["p_title"]!,
          ...args,
        });
        expect(error).toBeNull();
        return data as string;
      };
      const diary = await add(ugo, {
        p_title: "Diario segreto con lucchetto",
        p_url: "https://negozio.example/diario",
        p_note: "Lo vuole tanto",
      });
      await add(vera, { p_title: "Set di acquerelli con pennelli" });

      // «Nonna Anna» takes the diary through the public function.
      const { data: link, error: linkError } = await ugo.client.rpc(
        "share_wishlist",
        { p_member_id: ctx.mia },
      );
      expect(linkError).toBeNull();
      const { data: outcome } = await ctx.admin.rpc(
        "reserve_public_wishlist_item",
        {
          p_code: link![0]!.code,
          p_item_id: diary,
          p_name: "Nonna Anna",
          p_giver_key: "k".repeat(40),
        },
      );
      expect(outcome).toBe("reserved");

      await ugo.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const file = await downloadData(page);
      expect(file.json.idee_regalo).toEqual([
        {
          titolo: "Diario segreto con lucchetto",
          link: "https://negozio.example/diario",
          nota: "Lo vuole tanto",
          aggiunta_il: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        },
      ]);
      expect(file.text).not.toContain("Set di acquerelli con pennelli");
      expect(file.text).not.toContain("Nonna Anna");
    });
  });

  test("CA-26: il file non contiene niente di quello che hanno inserito gli altri", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(async (ctx) => {
      const { u2, ritaId, adminMemberId } = ctx;
      await createEventAs(u2, [ritaId], "Prova coro", "household");
      await addShoppingAs(u2, "Pane");
      await createEventAs(
        ctx.user,
        [adminMemberId],
        MY_TITLES.shared,
        "household",
      );
      await ctx.user.signInContext(page.context(), baseURL as string);
      await openProfile(page);

      const file = await downloadData(page);
      // Sanity: what U put in is there.
      expect(file.json.impegni.map((e) => e.titolo)).toEqual([
        MY_TITLES.shared,
      ]);
      expect(file.text).not.toContain("Prova coro");
      expect(file.text).not.toContain("Pane");
      expect(file.text).not.toContain(u2.email);
      // The mail of the throwaway user is made with a uuid: it is the person's
      // own mail and is taken out; no other identifier may be left.
      expect(file.text.split(ctx.user.email).join("")).not.toMatch(UUID);
    });
  });

  test("CA-27: chi non ha inserito niente scarica liste vuote e le preferenze di partenza", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      // The starting time is what the database holds, not a fixed value.
      const startingTime = await savedDigestTime(user.id);
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const file = await downloadData(page);
      expect(file.json.impegni).toEqual([]);
      expect(file.json.da_fare).toEqual([]);
      expect(file.json.scadenze).toEqual([]);
      expect(file.json.spesa).toEqual([]);
      expect(file.json.spese).toEqual([]);
      expect(file.json.documenti).toEqual([]);
      expect(file.json.idee_regalo).toEqual([]);
      expect(file.json.spazi_fissati).toEqual([]);
      expect(file.json.avvisi_degli_spazi).toEqual([]);
      expect(file.json.preferenze_di_notifica).toBeNull();
      expect(file.json.preferenze).toEqual({
        all_apertura: "Io",
        sintesi_del_mattino: startingTime,
        visibilita_predefinita: "Occupato",
      });
    });
  });

  test("le preferenze di notifica e gli avvisi degli spazi sono nel file, solo i miei", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(async (ctx) => {
      const { user, u2 } = ctx;
      // U: «Spesa» on (the other four stay as they are) and an interest in
      // the space «chores» (the database only accepts a space the Nest can have).
      const mine = await user.client.rpc("set_notification_preference", {
        p_preference: "shopping",
        p_enabled: true,
      });
      expect(mine.error).toBeNull();
      const mineSpace = await user.client.rpc("add_space_interest", {
        p_space: "chores",
      });
      expect(mineSpace.error).toBeNull();
      // Rita: «Impegni» off and an interest in the space «projects».
      const hers = await u2.client.rpc("set_notification_preference", {
        p_preference: "events",
        p_enabled: false,
      });
      expect(hers.error).toBeNull();
      const herSpace = await u2.client.rpc("add_space_interest", {
        p_space: "projects",
      });
      expect(herSpace.error).toBeNull();

      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const file = await downloadData(page);
      expect(file.json.preferenze_di_notifica).toEqual({
        impegni: true,
        cose_da_fare_assegnate: true,
        spesa: true,
        liberi_insieme: true,
        sintesi_del_mattino: true,
      });
      expect(file.json.avvisi_degli_spazi.map((s) => s.spazio)).toEqual([
        "chores",
      ]);
    });
  });

  test("CA-28: il file di Giulia non ha niente di Casa D'Angelo", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A", "B");
    await signInAs(page.context(), baseURL as string, "B");
    await openProfile(page);
    const file = await downloadData(page);
    expect(file.json.account.mail).toBe(process.env.TEST_USER_B_EMAIL);
    expect(file.json.nest.nome).toBe("Casa Bianchi");
    expect(file.text).not.toContain("Casa D'Angelo");
    expect(file.text).not.toContain(process.env.TEST_USER_A_EMAIL as string);
  });

  test("CA-30: se la preparazione dà 500 non si scarica niente e c'è l'avviso del server", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await breakRoute(page, "/profilo/dati", "server");
      await openProfile(page);
      let downloads = 0;
      page.on("download", () => {
        downloads += 1;
      });
      // Visible only: the hidden streaming copy, as in `downloadData`.
      await rowOf(page, "Esporta i miei dati")
        .filter({ visible: true })
        .click();
      await expect(alertWith(page, DATA_SERVER_ERROR)).toHaveText(
        DATA_SERVER_ERROR,
      );
      expect(downloads).toBe(0);
    });
  });

  test("CA-30: se la richiesta non arriva (rete) il testo parla di connessione", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await breakRoute(page, "/profilo/dati", "network");
      await openProfile(page);
      let downloads = 0;
      page.on("download", () => {
        downloads += 1;
      });
      await rowOf(page, "Esporta i miei dati")
        .filter({ visible: true })
        .click();
      await expect(alertWith(page, DATA_NETWORK_ERROR)).toHaveText(
        DATA_NETWORK_ERROR,
      );
      expect(downloads).toBe(0);
    });
  });
});

test.describe("rotta /profilo/dati", () => {
  test("CA-29: solo POST, Origin controllato, niente dati senza sessione, no-store", async ({
    page,
    baseURL,
    request,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");

    const get = await page.request.get("/profilo/dati");
    expect(get.status()).toBe(405);

    const foreign = await page.request.post("/profilo/dati", {
      headers: { origin: "https://altro-sito.example" },
    });
    expect(foreign.status()).toBe(403);
    expect(await foreign.text()).not.toContain("account");

    // Without a session (a context with no cookies): no data.
    const anonymous = await request.post("/profilo/dati", { maxRedirects: 0 });
    expect([401, 302, 303, 307, 308]).toContain(anonymous.status());
    expect(await anonymous.text()).not.toContain("familynest");
    if (anonymous.status() === 401) {
      expect(anonymous.headers()["cache-control"] ?? "").toContain("no-store");
    }

    const ok = await page.request.post("/profilo/dati");
    expect(ok.status()).toBe(200);
    expect(ok.headers()["cache-control"] ?? "").toContain("no-store");
    expect(ok.headers()["content-disposition"] ?? "").toContain("attachment");
    expect(ok.headers()["content-type"] ?? "").toContain("application/json");
  });
});

// Documents (#764) and expenses of Conti (#771) in the file: only what the
// person wrote, read with their session.
test.describe("file «I tuoi dati»: documenti e spese", () => {
  test("CA-12 (#764): ci sono solo i documenti pronti di chi scarica, con i campi del file e nessun id", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(async (ctx) => {
      const { user, adminMemberId, ritaId, householdId } = ctx;
      // A bulk insert needs the same keys in every row.
      const rows = [
        {
          household_id: householdId,
          created_by_member_id: adminMemberId,
          title: "Polizza casa",
          topic: "home",
          is_private: false,
          mime_type: "application/pdf",
          size_bytes: 1234,
          page_count: 6,
          status: "ready",
        },
        {
          household_id: householdId,
          created_by_member_id: adminMemberId,
          title: "Referto privato",
          topic: "bills",
          is_private: true,
          mime_type: "image/jpeg",
          size_bytes: 99,
          status: "ready",
        },
        {
          household_id: householdId,
          created_by_member_id: adminMemberId,
          title: "Caricamento a metà",
          topic: "car",
          mime_type: "application/pdf",
          size_bytes: 10,
          status: "uploading",
        },
        {
          household_id: householdId,
          created_by_member_id: ritaId,
          title: "Libretto di Rita",
          topic: "car",
          mime_type: "application/pdf",
          size_bytes: 10,
          status: "ready",
        },
      ];
      const insert = await user.admin
        .from("documents")
        .insert(
          rows.map((row) => ({ is_private: false, page_count: null, ...row })),
        );
      expect(insert.error).toBeNull();

      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const file = await downloadData(page);
      expect(file.json.documenti.map((d) => d.nome).sort()).toEqual([
        "Polizza casa",
        "Referto privato",
      ]);
      const policy = file.json.documenti.find((d) => d.nome === "Polizza casa");
      expect(Object.keys(policy ?? {})).toEqual([
        "nome",
        "argomento",
        "solo_io",
        "tipo",
        "dimensione_byte",
        "pagine",
        "caricato_il",
      ]);
      expect(policy).toMatchObject({
        argomento: "Casa",
        solo_io: false,
        tipo: "PDF",
        dimensione_byte: 1234,
        pagine: 6,
      });
      expect(policy?.caricato_il).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+0[12]:00$/,
      );
      expect(
        file.json.documenti.find((d) => d.nome === "Referto privato"),
      ).toMatchObject({ solo_io: true, tipo: "immagine", pagine: null });
      expect(file.text).not.toContain("Libretto di Rita");
      expect(file.text).not.toContain("Caricamento a metà");
      expect(file.text).not.toContain("/storage/");
      expect(file.text).not.toContain("token=");
      // The mail of the throwaway user is made with a uuid: it is the person's
      // own and is taken out; no other identifier may be left.
      expect(file.text.split(user.email).join("")).not.toMatch(UUID);
    });
  });

  test("CA-1 ... CA-3, CA-9 (#771): le spese sono solo quelle scritte da chi scarica (anche la saldata), in ordine, con i campi del file", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(async (ctx) => {
      const { user, adminMemberId, ritaId, householdId } = ctx;
      const settlementId = randomUUID();
      const settlement = await user.admin.from("expense_settlements").insert({
        id: settlementId,
        household_id: householdId,
        created_by_member_id: adminMemberId,
        expense_count: 1,
        total_cents: 500,
        first_spent_on: "2026-11-06",
        last_spent_on: "2026-11-06",
      });
      expect(settlement.error).toBeNull();
      const base = {
        household_id: householdId,
        created_by_member_id: adminMemberId,
        paid_by_member_id: adminMemberId,
        settlement_id: null as string | null,
      };
      const rows = [
        {
          ...base,
          spent_on: "2026-11-10",
          amount_cents: 1,
          category: "other",
          is_private: true,
        },
        {
          ...base,
          spent_on: "2026-11-04",
          amount_cents: 123456,
          description: "Pizza con i nonni",
          category: "groceries",
        },
        {
          ...base,
          spent_on: "2026-11-03",
          amount_cents: 10_000_000,
          category: "home",
          paid_by_member_id: ritaId,
        },
        {
          ...base,
          spent_on: "2026-11-06",
          amount_cents: 500,
          description: "Saldata",
          category: "pets",
          settlement_id: settlementId,
        },
        // Written by another adult with an account and paid by A: not A's.
        {
          ...base,
          created_by_member_id: ritaId,
          spent_on: "2026-11-05",
          amount_cents: 987654,
          description: "Spesa di Rita",
          category: "car",
        },
      ];
      const insert = await user.admin
        .from("expenses")
        .insert(
          rows.map((row) => ({ description: null, is_private: false, ...row })),
        );
      expect(insert.error).toBeNull();

      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const file = await downloadData(page);
      expect(file.json.spese.map((s) => s.giorno)).toEqual([
        "2026-11-03",
        "2026-11-04",
        "2026-11-06",
        "2026-11-10",
      ]);
      // CA-1: saldata and solo_io, in the order of the days.
      expect(file.json.spese.map((s) => s.saldata)).toEqual([
        false,
        false,
        true,
        false,
      ]);
      expect(file.json.spese.map((s) => s.solo_io)).toEqual([
        false,
        false,
        false,
        true,
      ]);
      const [big, pizza, , tiny] = file.json.spese;
      expect(Object.keys(pizza ?? {})).toEqual([
        "giorno",
        "importo_euro",
        "per_che_cosa",
        "categoria",
        "chi_ha_pagato",
        "solo_io",
        "saldata",
        "scritta_il",
      ]);
      expect(pizza).toMatchObject({
        importo_euro: 1234.56,
        per_che_cosa: "Pizza con i nonni",
        categoria: "Spesa",
        solo_io: false,
        saldata: false,
      });
      expect(pizza?.chi_ha_pagato).toBeTruthy();
      expect(pizza?.scritta_il).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+0[12]:00$/,
      );
      expect(big).toMatchObject({
        importo_euro: 100000,
        per_che_cosa: null,
        categoria: "Casa",
        chi_ha_pagato: "Rita",
        solo_io: false,
      });
      expect(tiny).toMatchObject({
        importo_euro: 0.01,
        categoria: "Altro",
        solo_io: true,
      });
      expect(file.text).not.toContain("Spesa di Rita");
      expect(file.text).not.toMatch(
        /"(saldi|passaggi|trasferimenti|a_testa|quota)"/,
      );
      // The mail of the throwaway user is made with a uuid: it is the person's
      // own and is taken out; no other identifier may be left.
      expect(file.text.split(user.email).join("")).not.toMatch(UUID);
    });
  });

  test("CA-4 (#771): sei spese, una per categoria, escono nell'ordine dei giorni", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async (ctx) => {
      const { user, adminMemberId, householdId } = ctx;
      // Written in the opposite order of the days.
      const categories = [
        ["other", "2026-11-06"],
        ["car", "2026-11-05"],
        ["pets", "2026-11-04"],
        ["children", "2026-11-03"],
        ["home", "2026-11-02"],
        ["groceries", "2026-11-01"],
      ] as const;
      for (const [category, spent_on] of categories) {
        const insert = await user.admin.from("expenses").insert({
          household_id: householdId,
          created_by_member_id: adminMemberId,
          paid_by_member_id: adminMemberId,
          amount_cents: 100,
          spent_on,
          category,
        });
        expect(insert.error).toBeNull();
      }
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const file = await downloadData(page);
      expect(file.json.spese.map((s) => s.categoria)).toEqual([
        "Spesa",
        "Casa",
        "Figli",
        "Animali",
        "Auto",
        "Altro",
      ]);
    });
  });

  test("CA-5 (#771): a parità di giorno vale l'ordine in cui le spese sono state scritte", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async (ctx) => {
      const { user, adminMemberId, householdId } = ctx;
      // One request each: `created_at` is different, and it is not the order
      // of the ids (random).
      for (const [description, spent_on] of [
        ["Dieci novembre", "2026-11-10"],
        ["Due novembre, la prima", "2026-11-02"],
        ["Due novembre, la seconda", "2026-11-02"],
      ] as const) {
        const insert = await user.admin.from("expenses").insert({
          household_id: householdId,
          created_by_member_id: adminMemberId,
          paid_by_member_id: adminMemberId,
          amount_cents: 100,
          category: "other",
          description,
          spent_on,
        });
        expect(insert.error).toBeNull();
      }
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const file = await downloadData(page);
      expect(file.json.spese.map((s) => s.per_che_cosa)).toEqual([
        "Due novembre, la prima",
        "Due novembre, la seconda",
        "Dieci novembre",
      ]);
    });
  });

  test("CA-6 (#771): se chi ha pagato esce dal Nest la spesa resta, con chi_ha_pagato null", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(async (ctx) => {
      const { user, adminMemberId, ritaId, householdId } = ctx;
      const insert = await user.admin.from("expenses").insert({
        household_id: householdId,
        created_by_member_id: adminMemberId,
        paid_by_member_id: ritaId,
        amount_cents: 2500,
        category: "home",
        description: "Pagata da Rita",
        spent_on: "2026-11-04",
      });
      expect(insert.error).toBeNull();
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const before = await downloadData(page);
      expect(before.json.spese).toHaveLength(1);
      expect(before.json.spese[0]?.chi_ha_pagato).toBe("Rita");

      // Rita leaves the Nest.
      const leave = await user.admin
        .from("household_members")
        .delete()
        .eq("id", ritaId);
      expect(leave.error).toBeNull();

      await openProfile(page);
      const after = await downloadData(page);
      expect(after.json.spese).toHaveLength(1);
      expect(after.json.spese[0]).toMatchObject({
        per_che_cosa: "Pagata da Rita",
        chi_ha_pagato: null,
      });
    });
  });

  test("CA-14 (#764), CA-8 (#771): niente di ciò che è stato scritto in un altro Nest (SEED_HOME_B)", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async (ctx) => {
      const { user } = ctx;
      const home = await user.admin
        .from("households")
        .select("id")
        .eq("id", SEED_HOME_B)
        .maybeSingle();
      test.skip(!home.data, "SEED_HOME_B non c'è nel database di prova");
      const member = await user.admin
        .from("household_members")
        .select("id")
        .eq("household_id", SEED_HOME_B)
        .eq("kind", "adult")
        .not("user_id", "is", null)
        .limit(1)
        .maybeSingle();
      expect(member.error).toBeNull();
      const memberId = member.data?.id;
      expect(memberId).toBeTruthy();
      if (!memberId) return;

      const title = "Contratto segreto di Casa Bianchi";
      const description = "Cena segreta di Casa Bianchi";
      const document = await user.admin.from("documents").insert({
        household_id: SEED_HOME_B,
        created_by_member_id: memberId,
        title,
        topic: "bills",
        mime_type: "application/pdf",
        size_bytes: 10,
        status: "ready",
      });
      expect(document.error).toBeNull();
      const expense = await user.admin.from("expenses").insert({
        household_id: SEED_HOME_B,
        created_by_member_id: memberId,
        paid_by_member_id: memberId,
        amount_cents: 987654,
        category: "groceries",
        description,
        spent_on: "2026-11-04",
      });
      expect(expense.error).toBeNull();
      try {
        await user.signInContext(page.context(), baseURL as string);
        await openProfile(page);
        const file = await downloadData(page);
        expect(file.json.documenti).toEqual([]);
        expect(file.json.spese).toEqual([]);
        expect(file.text).not.toContain(title);
        expect(file.text).not.toContain(description);
        expect(file.text).not.toContain("9876.54");
        expect(file.text).not.toContain("object_path");
        expect(file.text).not.toContain("/storage/");
        expect(file.text).not.toContain("token=");
      } finally {
        await user.admin.from("documents").delete().eq("title", title);
        await user.admin
          .from("expenses")
          .delete()
          .eq("description", description);
      }
    });
  });
});
