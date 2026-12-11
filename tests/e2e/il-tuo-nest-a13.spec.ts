import { expect, test, type Page } from "@playwright/test";
import {
  addDaysToDayKey,
  formatAge,
  todayKeyInRome,
} from "../../src/lib/datetime";
import {
  createThrowawayUser,
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";

// «Il tuo Nest» (A13, #546), the criteria that a throwaway user can show: the
// states of the page, the invitation, the page of an adult, the redirects.
// The seeded users of the old tests are not used: every test builds the Nest
// it needs and deletes the user at the end (LEZIONI). Phone only (390 px):
// the computer shape depends on the shared pieces of #797.

test.skip(!throwawayConfigured(), throwawaySkipReason);

const YEARS = (n: number) =>
  addDaysToDayKey(todayKeyInRome(), -(365 * n + Math.ceil(n / 4) + 40));

async function withNest(
  body: (user: ThrowawayUser) => Promise<void>,
  options: { household?: "single" | "family_with_children" } = {},
) {
  const user = await createThrowawayUser("Marco Bianchi");
  try {
    const { error } = await user.client.rpc("create_household", {
      name: "Casa Bianchi",
      household_type: options.household ?? "family_with_children",
      member_name: "Marco",
      color: "pomodoro",
    });
    if (error) throw new Error("Nest di prova non creato");
    await body(user);
  } finally {
    await user.remove();
  }
}

async function addMember(
  user: ThrowawayUser,
  values: {
    name: string;
    kind: "child" | "pet";
    color: "salvia" | "cobalto" | "zafferano" | "cannella";
    birth?: string;
    species?: "dog" | "cat";
  },
) {
  const { error } = await user.client.rpc("add_household_member", {
    p_name: values.name,
    p_kind: values.kind,
    p_color: values.color,
    ...(values.birth ? { p_birth_date: values.birth } : {}),
    ...(values.species ? { p_species: values.species } : {}),
  });
  if (error) throw new Error(`Membro ${values.name} non aggiunto`);
}

async function seedFull(user: ThrowawayUser) {
  await addMember(user, {
    name: "Sofia",
    kind: "child",
    color: "salvia",
    birth: YEARS(9),
  });
  await addMember(user, {
    name: "Biscotto",
    kind: "pet",
    color: "zafferano",
    birth: YEARS(4),
    species: "dog",
  });
  await addMember(user, {
    name: "Miele",
    kind: "pet",
    color: "cannella",
    species: "cat",
  });
  const { error } = await user.client.rpc("invite_adult", {
    p_name: "Giorgia",
    p_color: "peonia",
  });
  if (error) throw new Error("Invito di prova non creato");
}

async function open(page: Page, user: ThrowawayUser, baseURL?: string) {
  await user.signInContext(page.context(), baseURL as string);
  await page.goto("/nest");
  await expect(
    page.getByRole("heading", { level: 1, name: "Il tuo Nest" }),
  ).toBeVisible();
}

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "mobile", "Criterio valido solo a 390 px");
});

test.describe("pagina", () => {
  test("CA-1, CA-2, CA-3, CA-5, CA-10: gruppi, righe, invito in attesa, impostazioni", async ({
    page,
    baseURL,
  }) => {
    await withNest(async (user) => {
      await seedFull(user);
      await open(page, user, baseURL);
      await expect(page.getByText("Casa Bianchi")).toHaveCount(0);

      const persone = page.getByRole("heading", {
        level: 2,
        name: "Persone 2",
      });
      const attesa = page.getByRole("heading", {
        level: 2,
        name: "In attesa 1",
      });
      const animali = page.getByRole("heading", {
        level: 2,
        name: "Animali 2",
      });
      await expect(persone).toBeVisible();
      await expect(attesa).toBeVisible();
      await expect(animali).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Invita una persona" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Aggiungi un figlio o un animale" }),
      ).toBeVisible();

      // CA-2: lines under the names, no words of the old design.
      const marco = page.getByRole("link", { name: /Marco\s*Tu$/ });
      await expect(marco).toHaveAttribute("href", "/profilo");
      await expect(
        page.getByRole("link", {
          name: new RegExp(`Sofia\\s*${formatAge(YEARS(9))}$`),
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", {
          name: new RegExp(`Biscotto\\s*Cane · ${formatAge(YEARS(4))}$`),
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Miele\s*Gatto$/ }),
      ).toBeVisible();
      for (const word of ["Figlia", "Figlio", "Adulta", "amministratore"]) {
        await expect(page.getByText(word)).toHaveCount(0);
      }

      // CA-3: initials of the circles (Miele shares the M with Marco).
      await expect(
        page.getByRole("link", { name: /Miele\s*Gatto$/ }).locator(".avatar"),
      ).toHaveText("Mi");
      await expect(marco.locator(".avatar")).toHaveText("M");

      // CA-5: the invitation, not a link.
      await expect(
        page.getByText("Invito mandato oggi · vale ancora 7 giorni"),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Manda di nuovo l'invito a Giorgia" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Annulla l'invito a Giorgia" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "Finché Giorgia non entra non vede niente. Il suo colore, il rosa, è già tenuto da parte.",
        ),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: /Giorgia/ })).toHaveCount(0);

      // CA-10: the row to the settings and nothing else at the bottom.
      await expect(
        page.getByRole("link", { name: "Impostazioni del Nest" }),
      ).toHaveAttribute("href", "/impostazioni");
      for (const gone of [
        "Calendari collegati",
        "Notifiche, privacy, aspetto",
        "Il vostro piano",
        "Propositi di casa",
      ]) {
        await expect(page.getByText(gone)).toHaveCount(0);
      }
    });
  });

  test("CA-8: da solo, «Persone 1», il riquadro e i due pulsanti", async ({
    page,
    baseURL,
  }) => {
    await withNest(
      async (user) => {
        await open(page, user, baseURL);
        await expect(
          page.getByRole("heading", { level: 2, name: "Persone 1" }),
        ).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Per ora ci sei solo tu" }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Invita una persona" }),
        ).toHaveCount(1);
        await expect(
          page.getByRole("button", { name: "Aggiungi un figlio o un animale" }),
        ).toHaveCount(1);
        await expect(
          page.getByRole("heading", { level: 2, name: /Animali/ }),
        ).toHaveCount(0);
        await expect(page.getByText("Impostazioni del Nest")).toHaveCount(0);
        // Only the title of the box says it, nowhere else.
        await expect(page.getByText(/per ora ci sei solo tu/i)).toHaveCount(1);
      },
      { household: "single" },
    );
  });

  test("CA-43: senza animali il titolo non ha il numero e c'è la frase", async ({
    page,
    baseURL,
  }) => {
    await withNest(async (user) => {
      await addMember(user, { name: "Sofia", kind: "child", color: "salvia" });
      await open(page, user, baseURL);
      await expect(
        page.getByRole("heading", { level: 2, name: "Animali", exact: true }),
      ).toBeVisible();
      await expect(page.getByText("Nessun animale, per ora.")).toBeVisible();
    });
  });
});

test.describe("invito", () => {
  test("CA-12, CA-13, CA-14: il modulo, il nome vuoto, il nome troppo lungo", async ({
    page,
    baseURL,
  }) => {
    await withNest(async (user) => {
      await addMember(user, { name: "Sofia", kind: "child", color: "salvia" });
      await open(page, user, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = page.getByRole("dialog", { name: "Invita una persona" });
      await expect(dialog).toBeVisible();
      const name = dialog.getByRole("textbox", { name: "Come si chiama" });
      await expect(name).toBeFocused();

      // Corallo (Marco) and Menta (Sofia) are off.
      await expect(
        dialog.getByRole("radio", { name: /^Corallo/ }),
      ).toBeDisabled();
      await expect(
        dialog.getByRole("radio", { name: /^Menta/ }),
      ).toBeDisabled();

      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      await expect(
        dialog.getByText("Scrivi il nome per continuare."),
      ).toBeVisible();
      await expect(name).toHaveAttribute("aria-invalid", "true");

      await name.fill("x".repeat(41));
      await expect(name).toHaveValue("x".repeat(40));
    });
  });

  test("CA-15, CA-17, CA-25: invito, foglio di invio, copia del link, annulla", async ({
    page,
    baseURL,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: baseURL as string,
    });
    await withNest(async (user) => {
      await addMember(user, { name: "Sofia", kind: "child", color: "salvia" });
      await open(page, user, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = page.getByRole("dialog", { name: "Invita una persona" });
      await dialog
        .getByRole("textbox", { name: "Come si chiama" })
        .fill("  Nonna   Rita ");
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();

      const send = page.getByRole("dialog", {
        name: "Manda l'invito a Nonna Rita",
      });
      await expect(send).toBeVisible();
      await expect(
        send.getByRole("textbox", { name: "Il tuo messaggio" }),
      ).toHaveValue(
        /^Ciao Nonna Rita, ti invito in casa nostra su FamilyNest: /,
      );

      // «Copia il link»: only the link in the clipboard, and the toast.
      await send.getByRole("button", { name: "Copia il link" }).click();
      await expect(
        page.getByText("Link copiato. Mandalo a Nonna Rita dove preferisci."),
      ).toBeVisible();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toMatch(/\/invito\/[0-9a-f]{64}$/);

      // The person is in «In attesa» and the saved name has no extra spaces.
      await expect(
        page.getByRole("heading", { level: 2, name: "In attesa 1" }),
      ).toBeVisible();
      await expect(page.getByText("Nonna Rita", { exact: true })).toBeVisible();

      // CA-25: cancel the invitation.
      await page
        .getByRole("button", { name: "Annulla l'invito a Nonna Rita" })
        .click();
      const confirm = page.getByRole("alertdialog");
      await confirm.getByRole("button", { name: "Annulla l'invito" }).click();
      await expect(page.getByText("Invito annullato.")).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 2, name: /In attesa/ }),
      ).toHaveCount(0);
      const { data } = await user.client
        .from("household_members")
        .select("name")
        .eq("name", "Nonna Rita");
      expect(data).toEqual([]);
    });
  });
});

test.describe("scheda e aggiunta", () => {
  test("CA-32, CA-35: gli indirizzi dei membri", async ({ page, baseURL }) => {
    await withNest(async (user) => {
      await seedFull(user);
      await open(page, user, baseURL);
      const { data } = await user.client
        .from("household_members")
        .select("id, name, user_id");
      const find = (name: string) => data?.find((m) => m.name === name)?.id;

      await page.goto(`/membri/${find("Marco")}`);
      await expect(page).toHaveURL(/\/profilo$/);

      await page.goto(`/membri/${find("Giorgia")}`);
      await expect(page).toHaveURL(/\/nest$/);

      await page.goto(`/membri/${find("Sofia")}`);
      await expect(page).toHaveURL(/\/figli\//);

      await page.goto("/membri/00000000-0000-4000-8000-000000000000");
      await expect(
        page.getByRole("heading", { name: /^Questa pagina non c.è$/ }),
      ).toBeVisible();
    });
  });

  test("CA-42, CA-33: il + di «Animali» apre il foglio con «Animale» scelto", async ({
    page,
    baseURL,
  }) => {
    await withNest(async (user) => {
      await addMember(user, { name: "Sofia", kind: "child", color: "salvia" });
      await open(page, user, baseURL);
      await page
        .getByRole("button", { name: "Aggiungi un figlio o un animale" })
        .last()
        .click();
      const sheet = page.getByRole("dialog", {
        name: "Aggiungi un figlio o un animale",
      });
      await expect(sheet).toBeVisible();
      await expect(
        sheet.getByRole("button", { name: "Animale", pressed: true }),
      ).toBeVisible();
      await expect(sheet.getByText("Adulto", { exact: true })).toHaveCount(0);

      await sheet.getByText("Gatto", { exact: true }).click();
      await sheet.getByRole("textbox", { name: "Nome" }).fill("Fiocco");
      await sheet
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { level: 2, name: "Animali 1" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Fiocco\s*Gatto$/ }),
      ).toBeVisible();
    });
  });
});
