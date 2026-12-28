import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { MEMBER_COLOR_TAKEN_ERROR } from "../../src/lib/member-texts";
import {
  admin,
  button,
  isMobile,
  LAURA,
  link,
  needsUsers,
  openStep,
  signIn,
  steps,
  text,
  visible,
  withCreator,
  type MemberRow,
} from "../fixtures/primo-avvio";

// First start, step 2 «Chi c'è nel tuo Nest?» (A21 #554 CA-5..CA-10, CA-29,
// CA-36; still valid criteria of #13).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/onboarding/persone";
const TITLE = "Chi c'è nel tuo Nest?";

/** `YYYY-MM-DD` some years and a month before today. */
function yearsAgo(years: number): string {
  const day = new Date();
  day.setUTCFullYear(day.getUTCFullYear() - years);
  day.setUTCDate(day.getUTCDate() - 40);
  return day.toISOString().slice(0, 10);
}

const FAMILY: MemberRow[] = [
  LAURA,
  { name: "Sofia", kind: "child", color: "salvia", birth_date: yearsAgo(9) },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
];

/** The faces on a phone, the rows on a computer. */
const people = (page: Page) =>
  page
    .getByRole("list", { name: "Persone del Nest" })
    .filter(visible)
    .getByRole("button")
    .filter({ hasNotText: "una persona o un animale" });

const addButton = (page: Page) =>
  page
    .getByRole("button", { name: "Aggiungi una persona o un animale" })
    .filter(visible);

const sheet = (page: Page) => page.getByRole("dialog");

async function memberRows(householdId: string) {
  const { data, error } = await admin()
    .from("household_members")
    .select("id, name, kind, color, birth_date")
    .eq("household_id", householdId)
    .order("created_at")
    .order("id");
  if (error) throw new Error("Membri di prova non letti");
  return data;
}

test("CA-5: sopratitolo, titolo, spiegazione e persone in ordine con la loro riga", async ({
  page,
  baseURL,
}) => {
  await withCreator("family_with_children", FAMILY, async ({ user }) => {
    await signIn(page, user, baseURL);
    await openStep(page, PATH, TITLE);
    await expect(page).toHaveTitle(`FamilyNest · ${TITLE}`);
    await expect(text(page, "La tua famiglia")).toBeVisible();
    await expect(
      text(
        page,
        "Nest è la tua casa su FamilyNest: le persone e gli animali che vivono con te, fino a 10.",
      ),
    ).toBeVisible();
    await expect(steps(page, 2, 4)).toBeVisible();
    const lines = [
      ["Marco", "Tu"],
      ["Laura", "Adulto · riceverà un invito"],
      ["Sofia", "9 anni"],
      ["Biscotto", "Cane"],
    ];
    await expect(people(page)).toHaveCount(lines.length);
    for (const [i, [name, line]] of lines.entries()) {
      await expect(people(page).nth(i)).toContainText(name!);
      await expect(people(page).nth(i)).toContainText(line!);
    }
  });
});

test("CA-6, #13 CA-9: in coppia il sopratitolo è «La tua casa»; da solo c'è una sola persona e «Passo 2 di 3»", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    await openStep(page, PATH, TITLE);
    await expect(text(page, "La tua casa")).toBeVisible();
  });
  await withCreator("single", [], async ({ user }) => {
    await page.context().clearCookies();
    await signIn(page, user, baseURL);
    await openStep(page, PATH, TITLE);
    await expect(people(page)).toHaveCount(1);
    await expect(steps(page, 2, 3)).toBeVisible();
    await expect(addButton(page)).toBeVisible();
    await button(page, "Continua").click();
    await expect(page).toHaveURL(/\/onboarding\/calendario$/);
  });
});

test("CA-7, CA-8: un animale senza nome è rifiutato; «Miele», gatto, nasce con la sua specie; un adulto non crea inviti", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [], async ({ user, householdId }) => {
    await signIn(page, user, baseURL);
    await openStep(page, PATH, TITLE);

    await addButton(page).click();
    const add = sheet(page);
    await add.getByRole("button", { name: "Animale", exact: true }).click();
    await add.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(add.getByText("Scrivi il nome per continuare.")).toBeVisible();
    expect(await memberRows(householdId)).toHaveLength(1);

    await add.getByRole("textbox", { name: "Nome" }).fill("Miele");
    await add.getByRole("button", { name: "Gatto", exact: true }).click();
    await add.getByRole("radio", { name: "Cannella" }).click();
    await add.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(add).toHaveCount(0);
    await expect(people(page)).toHaveCount(2);
    await expect(people(page).nth(1)).toContainText("Miele");
    await expect(people(page).nth(1)).toContainText("Gatto");
    await expect(addButton(page)).toBeFocused();
    const miele = (await memberRows(householdId))[1]!;
    expect(miele).toMatchObject({ name: "Miele", kind: "pet" });
    expect(miele.color).toBe("cannella");
    const profile = await admin()
      .from("pet_profiles")
      .select("species")
      .eq("member_id", miele.id)
      .single();
    expect(profile.data?.species).toBe("cat");

    await addButton(page).click();
    await add.getByRole("button", { name: "Adulto", exact: true }).click();
    await add.getByRole("textbox", { name: "Nome" }).fill("Laura");
    await add.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(people(page)).toHaveCount(3);
    const invites = await admin()
      .from("invitations")
      .select("id")
      .eq("household_id", householdId);
    expect(invites.data).toHaveLength(0);
  });
});

for (const kind of ["Animale", "Figlio o figlia"] as const) {
  test(`#554 CA-7: «${kind}» con un colore preso nel frattempo: il foglio lo dice, non nasce nessuno e con un altro colore riesce`, async ({
    page,
    baseURL,
  }) => {
    await withCreator(
      "family_with_children",
      [],
      async ({ user, householdId }) => {
        await signIn(page, user, baseURL);
        await openStep(page, PATH, TITLE);
        await addButton(page).click();
        const add = sheet(page);
        await add.getByRole("button", { name: kind, exact: true }).click();
        await add.getByRole("textbox", { name: "Nome" }).fill("Miele");
        const cannella = add.getByRole("radio", { name: "Cannella" });
        await cannella.click();
        // From another tab, after the sheet has read the free colours.
        const meanwhile = await user.client.rpc("add_household_member", {
          p_name: "Ada",
          p_kind: "adult",
          p_color: "cannella",
        });
        expect(meanwhile.error).toBeNull();
        await add
          .getByRole("button", { name: "Aggiungi", exact: true })
          .click();
        await expect(add.getByText(MEMBER_COLOR_TAKEN_ERROR)).toBeVisible();
        await expect(add.getByRole("textbox", { name: "Nome" })).toHaveValue(
          "Miele",
        );
        expect((await memberRows(householdId)).map((r) => r.name)).toEqual([
          "Marco",
          "Ada",
        ]);

        // «Menta» is the name of the colour `salvia`.
        await add.getByRole("radio", { name: "Menta", exact: true }).click();
        await add
          .getByRole("button", { name: "Aggiungi", exact: true })
          .click();
        await expect(add).toHaveCount(0);
        const miele = (await memberRows(householdId))[2]!;
        expect(miele).toMatchObject({ name: "Miele", color: "salvia" });
      },
    );
  });
}

test("#13 CA-23: se il salvataggio non parte, l'avviso lo dice e nulla cambia", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [], async ({ user, householdId }) => {
    await signIn(page, user, baseURL);
    await openStep(page, PATH, TITLE);
    await addButton(page).click();
    const add = sheet(page);
    await add.getByRole("textbox", { name: "Nome" }).fill("Laura");
    await page.route("**/onboarding/persone", async (route) => {
      if (route.request().method() === "POST") await route.abort("failed");
      else await route.continue();
    });
    await add.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(add.getByRole("alert")).toContainText("connessione");
    await expect(add.getByRole("textbox", { name: "Nome" })).toHaveValue(
      "Laura",
    );
    expect(await memberRows(householdId)).toHaveLength(1);
  });
});

test("CA-9: con 10 membri «Aggiungi» non c'è", async ({ page, baseURL }) => {
  const colors = [
    "glicine",
    "salvia",
    "cobalto",
    "peonia",
    "ceruleo",
    "lampone",
    "basilico",
    "zafferano",
    "cannella",
  ];
  await withCreator(
    "roommates",
    colors.map((color, i) => ({ name: `Ada ${i}`, kind: "adult", color })),
    async ({ user }) => {
      await signIn(page, user, baseURL);
      await openStep(page, PATH, TITLE);
      await expect(people(page)).toHaveCount(10);
      await expect(addButton(page)).toHaveCount(0);
    },
  );
});

test("CA-10: toccando Sofia si cambia il colore e il database lo ricorda", async ({
  page,
  baseURL,
}) => {
  await withCreator(
    "family_with_children",
    FAMILY,
    async ({ user, members }) => {
      await signIn(page, user, baseURL);
      await openStep(page, PATH, TITLE);
      await people(page).filter({ hasText: "Sofia" }).click();
      const edit = page.getByRole("dialog", { name: "Modifica Sofia" });
      await edit.getByRole("radio", { name: "Rosa", exact: true }).click();
      await edit.getByRole("button", { name: "Salva" }).click();
      await expect(edit).toHaveCount(0);
      await expect(
        people(page).filter({ hasText: "Sofia" }).locator(".avatar"),
      ).toHaveClass(/membro-peonia/);
      const row = await admin()
        .from("household_members")
        .select("color")
        .eq("id", members["Sofia"]!)
        .single();
      expect(row.data?.color).toBe("peonia");
    },
  );
});

test("#13 CA-27: «Indietro» porta al passo 1 con la risposta salvata", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [], async ({ user }) => {
    await signIn(page, user, baseURL);
    await openStep(page, PATH, TITLE);
    const back = link(page, "Indietro");
    await expect(back).toHaveAttribute("href", "/onboarding?cambia=1");
    await back.click();
    await expect(
      page.getByRole("radio", { name: /In coppia/ }),
    ).toHaveAttribute("aria-checked", "true");
  });
});

test("CA-36: il Nest di un altro non è mai nelle risposte", async ({
  page,
  baseURL,
}) => {
  needsUsers();
  await withCreator(
    "couple",
    [{ name: "Ottavia", kind: "adult", color: "glicine" }],
    async (other) => {
      await withCreator("couple", [LAURA], async ({ user }) => {
        await signIn(page, user, baseURL);
        const bodies: string[] = [];
        page.on("response", async (response) => {
          if (
            ["document", "fetch", "xhr"].includes(
              response.request().resourceType(),
            )
          ) {
            bodies.push(await response.text().catch(() => ""));
          }
        });
        for (const path of [PATH, "/onboarding/pronto", "/oggi"]) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
            timeout: 20_000,
          });
        }
        const all = bodies.join("\n");
        expect(all).not.toContain("Ottavia");
        for (const id of Object.values(other.members)) {
          expect(all).not.toContain(id);
        }
      });
    },
  );
});

test("CA-29: chi è entrato con un invito va a /oggi dai passi di chi crea la casa", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async ({ members }) => {
    const { createThrowawayUser } = await import("../fixtures/throwaway-user");
    const token = await admin()
      .from("invitations")
      .insert({
        household_id: (
          await admin()
            .from("household_members")
            .select("household_id")
            .eq("id", members["Laura"]!)
            .single()
        ).data!.household_id,
        member_id: members["Laura"]!,
        invited_by_member_id: members["Marco"]!,
      })
      .select("token")
      .single();
    if (token.error) throw new Error("Invito di prova non creato");
    const laura = await createThrowawayUser("Laura Bianchi");
    try {
      const accepted = await laura.client.rpc("accept_invitation_with_color", {
        p_token: token.data.token,
        p_color: "glicine",
      });
      if (accepted.error) throw new Error("Invito di prova non accettato");
      await signIn(page, laura, baseURL);
      for (const path of [PATH, "/onboarding/invito", "/onboarding/pronto"]) {
        await page.goto(path);
        await expect(page).toHaveURL(/\/oggi/);
      }
    } finally {
      await laura.remove();
    }
  });
});

test("#13 CA-35: le azioni del passo 2 usano il client dell'utente, mai quello amministrativo", () => {
  const source = readFileSync("src/app/onboarding/persone/actions.ts", "utf8");
  expect(source).toContain('from "@/lib/supabase/server"');
  expect(source).not.toMatch(/service_role|SERVICE_ROLE|supabase\/admin/);
});

test("CA-39: al computer righe con «Cambia», un solo h1 e le tacche in cima", async ({
  page,
  baseURL,
}) => {
  test.skip(isMobile(), "Solo computer");
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    await openStep(page, PATH, TITLE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(text(page, "Casa Bianchi prende forma.")).toBeVisible();
    await expect(people(page).nth(1)).toContainText("Cambia");
    const box = await steps(page, 2, 4).boundingBox();
    expect(box!.x).toBeGreaterThan(1280 / 2);
    expect(box!.y).toBeLessThan(80);
  });
});
