import { expect, test, type Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { createList, insertLink } from "../fixtures/desideri";
import { userWithNest } from "../fixtures/impostazioni";
import { waitHydrated } from "../fixtures/impostazioni-ca";
import { memberById, withMemberNest, withRita } from "../fixtures/membro";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";

// A18 (#551): the criteria that the main spec does not cover: CA-2, CA-6,
// CA-10 (sizes), CA-11, CA-15, CA-23, CA-25, CA-26 and CA-33. Seeded users
// only read; every test that writes uses throwaway users, deleted at the end.
// CA-29 (the read of the preferences answers 500) cannot be provoked from the
// browser: the read runs on the server, outside what Playwright can route.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const isMobile = () => test.info().project.name === "mobile";
const main = (page: Page) => page.getByRole("main");

function needsThrowaway() {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
}

async function open(page: Page, path: string, title: string) {
  await page.goto(path);
  await expect(
    page.getByRole("heading", { level: 1, name: title, exact: true }),
  ).toBeAttached();
  await waitHydrated(main(page));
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

test.describe("Impostazioni: criteri di Chi organizza e Aspetto", () => {
  test("CA-2: Laura, che non organizza, non ha «Cambia» su «Chi organizza»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(
      async ({ u2 }) => {
        await u2.signInContext(page.context(), baseURL as string);
        await open(page, "/impostazioni", "Impostazioni");
        await expect(main(page)).toContainText("Chi organizza");
        await expect(
          main(page).getByRole("button", { name: /^Cambia/ }),
        ).toHaveCount(0);
      },
      { notCouple: true },
    );
  });

  test("CA-11: l'aspetto di Marco non cambia quello di Laura", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(
      async ({ user, u2 }) => {
        const saved = await user.client
          .from("profiles")
          .update({ appearance: "dark" })
          .eq("id", user.id);
        expect(saved.error).toBeNull();
        await u2.signInContext(page.context(), baseURL as string);
        await open(page, "/impostazioni/aspetto", "Aspetto");
        await expect(
          page.getByRole("radio", {
            name: /^Come il (telefono|computer)/,
            checked: true,
          }),
        ).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute(
          "data-aspetto",
          "sistema",
        );
      },
      { notCouple: true },
    );
  });

  test("CA-10 (misure): da 900 × 600 «Come il computer», sotto «Come il telefono»", async ({
    page,
  }) => {
    test.skip(isMobile(), "Le misure le imposta il test");
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await open(page, "/impostazioni/aspetto", "Aspetto");
      await expect(
        page.getByRole("radio", { name: /^Come il computer/, checked: true }),
      ).toBeVisible();
      await expect(
        page.getByText("Segue il computer: adesso è spento", { exact: true }),
      ).toBeVisible();
      for (const size of [
        { width: 899, height: 844 },
        { width: 1280, height: 560 },
      ]) {
        await page.setViewportSize(size);
        await expect(
          page.getByRole("radio", { name: /^Come il telefono/, checked: true }),
        ).toBeVisible();
        await expect(
          page.getByText("Segue il telefono: adesso è spento", { exact: true }),
        ).toBeVisible();
      }
    } finally {
      await user.remove();
    }
  });

  test("in due, «Chi organizza» mostra entrambi scelti e bloccati", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await open(page, "/impostazioni", "Impostazioni");
      const change = main(page).getByRole("button", { name: /^Cambia/ });
      await waitHydrated(change);
      await change.click();
      const sheet = page.getByRole("dialog", { name: "Chi organizza" });
      await expect(
        sheet.getByText("In due, organizzate entrambi.", { exact: true }),
      ).toBeVisible();
      const chips = sheet.getByRole("button", { pressed: true });
      await expect(chips).toHaveCount(2);
      await expect(chips.first()).toBeDisabled();
      await expect(chips.last()).toBeDisabled();
    });
  });

  test("con un animale in casa non è una coppia: solo chi organizza è scelto e «Fatto» non dà il ruolo all'altro", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(
      async ({ user, ritaId }) => {
        await user.signInContext(page.context(), baseURL as string);
        await open(page, "/impostazioni", "Impostazioni");
        const change = main(page).getByRole("button", { name: /^Cambia/ });
        await waitHydrated(change);
        await change.click();
        const sheet = page.getByRole("dialog", { name: "Chi organizza" });
        await expect(
          sheet.getByText("In due, organizzate entrambi.", { exact: true }),
        ).toHaveCount(0);
        const chosen = sheet.getByRole("button", { pressed: true });
        await expect(chosen).toHaveCount(1);
        await expect(chosen.first()).toBeEnabled();
        await expect(
          sheet.getByRole("button", {
            name: "Rita",
            exact: true,
            pressed: false,
          }),
        ).toBeEnabled();
        await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
        await expect(sheet).toHaveCount(0);
        expect((await memberById(ritaId))?.is_admin).toBe(false);
      },
      { notCouple: true },
    );
  });

  test("a 1280 px, dopo «Scuro» la riga di Aspetto nell'elenco si aggiorna", async ({
    page,
  }) => {
    test.skip(isMobile(), "Criterio a 1280 px");
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/aspetto", "Aspetto");
      const nav = page.getByRole("navigation", {
        name: "Voci delle impostazioni",
      });
      await expect(nav.getByRole("link", { name: /^Aspetto/ })).toContainText(
        "Come il computer",
      );
      const dark = page.getByRole("radio", { name: "Scuro", exact: true });
      await waitHydrated(dark);
      await dark.click();
      await expect(nav.getByRole("link", { name: /^Aspetto/ })).toContainText(
        "Scuro",
      );
    } finally {
      await user.remove();
    }
  });

  test("CA-6: l'ingranaggio di /notifiche porta a /impostazioni/notifiche (tocco)", async ({
    page,
    baseURL,
  }) => {
    // At 1280 px the bar of the phone is not there: the way in is the menu on
    // the left of the pages of the Nest (covered by the layout specs).
    test.skip(!isMobile(), "L'ingranaggio c'è solo nella barra del telefono");
    test.skip(!usersConfigured("A"), skipReason("A"));
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto("/notifiche");
    const gear = page.getByRole("link", {
      name: "Impostazioni delle notifiche",
    });
    await expect(gear).toBeVisible();
    await gear.click();
    // Today the gear goes to `/impostazioni#notifiche`; the small
    // `shared/impostazioni-link` PR points it to `/impostazioni/notifiche`
    // (CA-6) and changes this line and the h1 below to «Notifiche».
    await expect(page).toHaveURL(/\/impostazioni#notifiche$/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Impostazioni",
        exact: true,
      }),
    ).toBeAttached();
  });
});

test.describe("Impostazioni: Notifiche e sintesi", () => {
  test("CA-15: la riga Notifiche dice se il silenzio è acceso", async ({
    page,
  }) => {
    test.skip(!isMobile(), "Criterio a 390 px");
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      for (const [enabled, line] of [
        [false, "Riepilogo alle 19:00"],
        [true, "Riepilogo alle 19:00 · silenzio dalle 22 alle 7"],
      ] as const) {
        const saved = await user.client.rpc("set_notification_preference", {
          p_preference: "quiet_hours",
          p_enabled: enabled,
        });
        expect(saved.error).toBeNull();
        await open(page, "/impostazioni", "Impostazioni");
        await expect(
          main(page).getByRole("link", { name: /^Notifiche/ }),
        ).toContainText(line);
        if (!enabled) {
          await expect(
            main(page).getByRole("link", { name: /^Notifiche/ }),
          ).not.toContainText("silenzio");
        }
      }
    } finally {
      await user.remove();
    }
  });

  test("CA-23: spenta la sintesi, la riga dice «Spenta» e le altre righe restano", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(
        page,
        "/impostazioni/notifiche/sintesi",
        "Sintesi del mattino",
      );
      const send = page.getByRole("switch", {
        name: "Mandami la sintesi",
        exact: true,
      });
      await waitHydrated(send);
      await expect(send).toHaveAttribute("aria-checked", "true");
      await send.click();
      await expect(send).toHaveAttribute("aria-checked", "false");
      await expect(send).not.toHaveAttribute("aria-busy", "true");
      await expect(
        page.getByRole("button", { name: /^Cambia A che ora/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Cambia In quali giorni/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("switch", {
          name: "Quante cose ci sono in spesa",
          exact: true,
        }),
      ).toBeVisible();
      await open(page, "/impostazioni/notifiche", "Notifiche");
      await expect(
        main(page).getByRole("link", { name: /^Sintesi del mattino/ }),
      ).toContainText("Spenta");
    } finally {
      await user.remove();
    }
  });

  test("CA-33: le scelte di Marco non cambiano quelle di Laura", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(
      async ({ user, u2 }) => {
        const off = await user.client.rpc("set_notification_preference", {
          p_preference: "deadlines",
          p_enabled: false,
        });
        expect(off.error).toBeNull();
        const mode = await user.client.rpc("set_notification_options", {
          p_delivery_mode: "each",
        });
        expect(mode.error).toBeNull();

        const other = await newSession(page, baseURL, u2);
        try {
          await open(other.page, "/impostazioni/notifiche", "Notifiche");
          await expect(
            other.page.getByRole("switch", { name: "Scadenze", exact: true }),
          ).toHaveAttribute("aria-checked", "true");
          await open(
            other.page,
            "/impostazioni/notifiche/ricezione",
            "Come vuoi riceverle",
          );
          await expect(
            other.page.getByRole("radio", {
              name: /^Subito solo quello che tocca a te/,
              checked: true,
            }),
          ).toBeVisible();
        } finally {
          await other.context.close();
        }
      },
      { notCouple: true },
    );
  });
});

test.describe("Impostazioni: Privacy, link accesi e inviti", () => {
  test("CA-25: «Link accesi» conta le liste con un link attivo", async ({
    page,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user, householdId }) => {
      const insertChild = async (name: string, color: string) => {
        const { data, error } = await user.admin
          .from("household_members")
          .insert({ household_id: householdId, kind: "child", name, color })
          .select("id")
          .single();
        if (error || !data) throw new Error(`Figlio di prova: ${name}`);
        return data.id as string;
      };
      const scope = { admin: user.admin, householdId };
      const sofia = await insertChild("Sofia", "salvia");
      const tommaso = await insertChild("Tommaso", "cobalto");
      const sofiaList = await createList(scope, sofia);
      const tommasoList = await createList(scope, tommaso);
      const inWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const occasion = inWeek.toISOString().slice(0, 10);
      await insertLink(scope, sofiaList, { occasion, expiresAt: inWeek });
      await insertLink(scope, tommasoList, {
        occasion,
        expiresAt: inWeek,
        closed: true,
      });

      await user.signInContext(
        page.context(),
        test.info().project.use.baseURL ?? "http://localhost:3000",
      );
      await open(page, "/impostazioni/privacy", "Privacy");
      const row = main(page).getByRole("link", { name: /^Link accesi/ });
      await expect(row).toContainText("1 · la lista dei desideri di Sofia");
      await expect(row).toHaveAttribute(
        "href",
        `/figli/${sofia}/lista-desideri`,
      );
    });
  });

  test("CA-25 (senza link): «Nessuno» e la riga non è un link", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/privacy", "Privacy");
      await expect(main(page).getByText("Link accesi")).toBeVisible();
      await expect(
        main(page).getByRole("link", { name: /^Link accesi/ }),
      ).toHaveCount(0);
      await expect(main(page).getByText("Nessuno").first()).toBeVisible();
    } finally {
      await user.remove();
    }
  });

  test("CA-26: «Inviti in attesa» vale per chi organizza e porta a /nest; Laura non lo vede", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(
      async ({ user, u2, addAdult, invite }) => {
        const anna = await addAdult("Nonna Anna", "salvia");
        await invite(anna);

        await user.signInContext(page.context(), baseURL as string);
        await open(page, "/impostazioni/privacy", "Privacy");
        const row = main(page).getByRole("link", { name: /^Inviti in attesa/ });
        await expect(row).toContainText("1 · Nonna Anna");
        await expect(row).toHaveAttribute("href", "/nest");

        const other = await newSession(page, baseURL, u2);
        try {
          await open(other.page, "/impostazioni/privacy", "Privacy");
          await expect(main(other.page)).not.toContainText("Inviti in attesa");
        } finally {
          await other.context.close();
        }
      },
      { notCouple: true },
    );
  });
});
