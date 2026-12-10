import {
  AGE,
  alertRows,
  birthFor,
  capitalDay,
  d,
  dAt,
  deleteOccasion,
  expect,
  expectSentence,
  memberId,
  nonnaAnnaAlert,
  openAt,
  recordResponses,
  RPC_LIST_OCCASIONS,
  runBirthdays,
  saveOccasion,
  setBirth,
  sofiaAlert,
  switchPreference,
  test,
  userOf,
} from "../fixtures/notifiche-compleanni";
import {
  failRequests,
  isMobileProject,
  markAllButton,
  newRows,
  pageText,
  reload,
  rowOf,
  rows,
} from "../fixtures/notifiche";

// Notifiche (#715, PR #728): lettura e campanella (CA-15, CA-16), date
// cambiate (CA-17 ... CA-19, dipendono dalla DB-11b #716), preferenze e
// contenuto nascosto (CA-20, CA-21), errore, isolamento e privacy (CA-22 ...
// CA-24). D è oggi a Roma; l'orologio del browser va a D + n.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const quietBell = (page: import("@playwright/test").Page) =>
  page.getByRole("link", { name: "Notifiche", exact: true });

/** The two unread alerts of CA-15: Sofia at 30 days and Nonna Anna at 7. */
async function twoAlerts(casa: Parameters<typeof sofiaAlert>[0]) {
  await sofiaAlert(casa);
  return nonnaAnnaAlert(casa);
}

test.describe("letto e campanella", () => {
  test("CA-15: la campanella conta 2, la pagina le mostra «Nuova» e dopo la visita la campanella è senza numeri", async ({
    page,
    baseURL,
    casa,
  }) => {
    await twoAlerts(casa);
    await openAt(page, baseURL, casa, "Marco", 0, {
      path: "/oggi",
      pause: false,
    });
    await expect(
      page.getByRole("link", { name: "Notifiche, 2 nuove" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Notifiche, 2 nuove" }).click();
    await expect(page).toHaveURL(/\/notifiche$/);
    await expect(rows(page)).toHaveCount(2);
    await expect(newRows(page)).toHaveCount(2);
    for (const row of await rows(page).all()) {
      await expect(row.getByText("Nuova.")).toHaveCount(1);
    }

    await expect
      .poll(
        async () =>
          (await alertRows(casa, "Marco")).filter((a) => a.read_at === null)
            .length,
      )
      .toBe(0);
    await page.goto("/oggi");
    await reload(page);
    await expect(quietBell(page)).toBeVisible();
  });

  test("CA-16: «Segna tutte come lette» scrive read_at su entrambi gli avvisi", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Il bottone c'è solo a 1280 px");
    await twoAlerts(casa);
    await openAt(page, baseURL, casa, "Marco", 0);
    await expect(newRows(page)).toHaveCount(2);

    await markAllButton(page).click();
    await expect(newRows(page)).toHaveCount(0);
    await expect
      .poll(async () => {
        const alerts = await alertRows(casa, "Marco");
        return alerts.length === 2 && alerts.every((a) => a.read_at !== null);
      })
      .toBe(true);
  });
});

test.describe("date cambiate o ricorrenza eliminata", () => {
  test("CA-17: spostare «Nonna Anna» fa sparire la riga e la campanella non conta più l'avviso", async ({
    page,
    baseURL,
    casa,
  }) => {
    const id = await nonnaAnnaAlert(casa);
    await saveOccasion(casa, "Laura", {
      id,
      kind: "birthday",
      title: "Nonna Anna",
      on: d(10),
    });

    await openAt(page, baseURL, casa, "Marco", 0, {
      path: "/oggi",
      pause: false,
    });
    await expect(quietBell(page)).toBeVisible();
    await page.goto("/notifiche");
    await expect(page.getByText("Tutto tranquillo")).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByText("Nonna Anna")).toHaveCount(0);
  });

  test("CA-18: correggere la data di nascita di Sofia fa sparire la riga e la campanella non conta più l'avviso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await setBirth(casa, "Sofia", birthFor(d(31)));

    await openAt(page, baseURL, casa, "Marco", 0, {
      path: "/oggi",
      pause: false,
    });
    await expect(quietBell(page)).toBeVisible();
    await page.goto("/notifiche");
    await expect(page.getByText("Tutto tranquillo")).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
  });

  test("CA-19: eliminare la ricorrenza fa sparire la riga e la campanella non la conta", async ({
    page,
    baseURL,
    casa,
  }) => {
    const id = await nonnaAnnaAlert(casa);
    await deleteOccasion(casa, id);

    await openAt(page, baseURL, casa, "Marco", 0, {
      path: "/oggi",
      pause: false,
    });
    await expect(quietBell(page)).toBeVisible();
    await page.goto("/notifiche");
    await expect(page.getByText("Tutto tranquillo")).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
  });
});

test.describe("preferenze e contenuto nascosto", () => {
  test("CA-20: con «Nascondi il contenuto» acceso la pagina mostra il testo completo, con nome ed età", async ({
    page,
    baseURL,
    casa,
  }) => {
    await switchPreference(casa, "Laura", "hide_content", true);
    await sofiaAlert(casa);
    await openAt(page, baseURL, casa, "Laura", 0);

    await expect(rows(page)).toHaveCount(1);
    await expectSentence(
      rows(page).first(),
      `Tra 30 giorni Sofia compie ${AGE} anni. ${capitalDay(d(0), d(30))}.`,
    );
  });

  test("CA-21 (vuoto): con «Compleanni» spento Marco non riceve l'avviso e vede «Tutto tranquillo»; Laura sì", async ({
    page,
    browser,
    viewport,
    baseURL,
    casa,
  }) => {
    await switchPreference(casa, "Marco", "birthdays", false);
    await setBirth(casa, "Sofia", birthFor(d(30)));
    await runBirthdays(casa, dAt(0, "09:00"));

    await openAt(page, baseURL, casa, "Marco", 0, { pause: false });
    await expect(page.getByText("Tutto tranquillo")).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await page.goto("/oggi");
    await reload(page);
    await expect(quietBell(page)).toBeVisible();

    const context = await browser.newContext({
      baseURL,
      viewport: viewport ?? undefined,
      locale: "it-IT",
      timezoneId: "Europe/Rome",
    });
    try {
      const other = await context.newPage();
      await openAt(other, baseURL, casa, "Laura", 0, { pause: false });
      await expect(rowOf(other, "Sofia compie")).toBeVisible();
    } finally {
      await context.close();
    }
  });
});

test.describe("errore, isolamento e privacy", () => {
  test("CA-22 (errore): se list_occasions risponde 500 la pagina mostra l'errore con «Riprova» e nessuna riga; poi «Riprova» mostra la riga", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    const restore = await failRequests(
      page,
      RPC_LIST_OCCASIONS,
      "POST",
      "server",
    );
    await openAt(page, baseURL, casa, "Marco", 0);

    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByText("boom")).toHaveCount(0);

    await restore();
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(rows(page)).toHaveCount(1);
    await expectSentence(
      rows(page).first(),
      `Tra 30 giorni Sofia compie ${AGE} anni. ${capitalDay(d(0), d(30))}.`,
    );
  });

  test("CA-23 (isolamento): Giulia, di un altro Nest, non vede Sofia né Nonna Anna, né nelle risposte di rete né nella campanella", async ({
    page,
    baseURL,
    casa,
    altra,
  }) => {
    await twoAlerts(casa);
    const sofiaId = memberId(casa, "Sofia");
    const occasions = (
      await userOf(casa, "Marco")
        .admin.from("occasions")
        .select("id")
        .eq("household_id", casa.householdId)
    ).data;
    expect(occasions?.length).toBeGreaterThan(0);

    const bodies = recordResponses(page);
    await openAt(page, baseURL, altra, "Giulia", 0, {
      path: "/oggi",
      pause: false,
    });
    await expect(quietBell(page)).toBeVisible();
    await page.goto("/notifiche");
    await expect(page.getByText("Tutto tranquillo")).toBeVisible();
    await expect(rows(page)).toHaveCount(0);

    const text = await pageText(page);
    expect(text).not.toContain("Sofia");
    expect(text).not.toContain("Nonna Anna");
    const traffic = await bodies();
    expect(traffic).not.toContain("Sofia");
    expect(traffic).not.toContain("Nonna Anna");
    expect(traffic).not.toContain(sofiaId);
    for (const occasion of occasions ?? []) {
      expect(traffic).not.toContain(occasion.id as string);
    }
  });

  test("CA-24 (privacy): nessuna risposta di rete della pagina contiene la data di nascita di Sofia né una chiave birth_date", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    const birth = birthFor(d(30));
    const bodies = recordResponses(page);
    await openAt(page, baseURL, casa, "Marco", 0);
    await expect(rows(page)).toHaveCount(1);

    const traffic = await bodies();
    expect(traffic.length).toBeGreaterThan(0);
    expect(traffic).not.toContain(birth);
    expect(traffic).not.toContain("birth_date");
  });
});
