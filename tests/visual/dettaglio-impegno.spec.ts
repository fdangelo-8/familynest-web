import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  CALL,
  CALL_SELECTED,
  CENA,
  DA_VERIFICARE,
  IMPORTED_LINK,
  NOW,
  NUOTO_DA_DECIDERE,
  detailUrl,
  installEventFake,
  type EventFakeOptions,
  type FakeRow,
} from "../fixtures/dettaglio-impegno-fake";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";
import { statusMessages } from "../fixtures/status";

// Page «Impegno» (A3, #536): one screenshot per state, at 390 and 1280 px
// (projects), light theme (the dark one is in dettaglio-impegno-scuro.spec.ts).
// The event is served by a fake of the database functions
// (fixtures/dettaglio-impegno-fake.ts): nothing is written to the database and
// the shots do not depend on what other suites do in the same Nest. Sign-in,
// the Nest and its members (Marco, Laura, Sofia, Tommaso, Biscotto) are real:
// test user A (Marco) is needed. The page clock is fixed to Tuesday 17
// November 2026, 10:00, the day before the Nuoto of `cb1-01`. The references
// are generated in the CI container (workflow visual-baseline). At 1280 px
// they are provisional (default 1 of the plan: sidebar and centred column).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function open(
  page: Page,
  options: EventFakeOptions = {},
  { day = "2026-11-18", ready = true }: { day?: string; ready?: boolean } = {},
) {
  await page.clock.install({ time: NOW });
  const fake = await installEventFake(page, options);
  await page.goto(detailUrl(day));
  if (ready) {
    await expect(page.getByTestId("impegno-dettaglio")).toBeVisible({
      timeout: 20_000,
    });
  }
  await page.evaluate(() => document.fonts.ready);
  return fake;
}

const main = (page: Page) => page.getByRole("main");

async function openEdit(page: Page) {
  // On the phone «Modifica» is in the bar, outside `main`.
  await page.getByRole("button", { name: "Modifica", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Modifica l'impegno", exact: true }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
}

const save = (page: Page) =>
  page
    .getByRole("dialog", { name: "Modifica l'impegno", exact: true })
    .getByRole("button", { name: "Salva", exact: true });

async function shot(page: Page, name: string, fullPage = false) {
  // The pointer sits on the last button tapped: no hover state in the shot.
  await page.mouse.move(0, 0);
  if (fullPage) {
    // The bar at the bottom of the phone is fixed: in a whole-page shot it
    // would sit in the middle of the page and cover the rows under it.
    await page.addStyleTag({ content: ".barra-basso { visibility: hidden; }" });
  }
  await expect(page).toHaveScreenshot(name, { fullPage });
}

/** A row of the detail, by the label it starts with. */
const rowOf = (page: Page, testId: string) => page.getByTestId(testId);

// --- the detail ----------------------------------------------------------------

test("dettaglio con un figlio (cb1-01): porta, riprende e dettagli", async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Nuoto Sofia",
  );
  await expect(
    page.getByRole("heading", { level: 2, name: "Chi porta e chi riprende" }),
  ).toBeVisible();
  await shot(page, "scheda.png", true);
});

test("dettaglio con «Da decidere» in «Lo riprende»", async ({ page }) => {
  await open(page, { row: NUOTO_DA_DECIDERE });
  await expect(rowOf(page, "impegno-riga-riprende")).toContainText(
    "Da decidere",
  );
  await shot(page, "scheda-da-decidere.png", true);
});

test("dettaglio di un impegno che non si ripete e senza figli", async ({
  page,
}) => {
  await open(page, { row: CENA }, { day: "2026-11-20" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Cena da Marta",
  );
  await expect(
    page.getByRole("heading", { level: 2, name: "Chi porta e chi riprende" }),
  ).toHaveCount(0);
  await shot(page, "scheda-senza-ripetizione.png", true);
});

test("«Da verificare» (mn1-26): riquadro e righe segnate", async ({ page }) => {
  await open(page, { row: DA_VERIFICARE }, { day: "2026-11-21" });
  await expect(page.getByTestId("impegno-da-verificare")).toBeVisible();
  await expect(page.getByText("· da verificare")).toHaveCount(2);
  await shot(page, "scheda-da-verificare.png", true);
});

test("privato visto da chi l'ha creato (cb1-04): «Che cosa vedono gli altri»", async ({
  page,
}) => {
  await open(page, { row: CALL }, { day: "2026-11-19" });
  await expect(
    page.getByRole("heading", { level: 2, name: "Che cosa vedono gli altri" }),
  ).toBeVisible();
  await shot(page, "scheda-privato.png", true);
});

test("«Solo alcune persone»: l'anteprima nomina chi vede tutto e chi no", async ({
  page,
}) => {
  await open(page, { row: CALL_SELECTED }, { day: "2026-11-19" });
  await expect(page.getByTestId("impegno-anteprima")).toBeVisible();
  await shot(page, "scheda-alcune-persone.png", true);
});

test("impegno importato: riga «Origine», niente «Elimina»", async ({
  page,
}) => {
  await open(page, { row: CENA, link: IMPORTED_LINK }, { day: "2026-11-20" });
  await expect(page.getByTestId("impegno-riga-origine")).toBeVisible();
  await expect(page.getByTestId("impegno-elimina")).toHaveCount(0);
  await shot(page, "scheda-importato.png", true);
});

// --- «Chi porta e chi riprende» -------------------------------------------------

test("foglio «Chi porta e chi riprende» (ap1-39)", async ({ page }) => {
  await open(page);
  await main(page)
    .getByRole("button", { name: "Cambia chi lo porta", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Chi porta e chi riprende", exact: true }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "foglio-porta-riprende.png");
});

test("foglio «Chi porta e chi riprende» con l'errore di salvataggio", async ({
  page,
}) => {
  const fake = await open(page);
  await main(page)
    .getByRole("button", { name: "Cambia chi lo riprende", exact: true })
    .click();
  const sheet = page.getByRole("dialog", {
    name: "Chi porta e chi riprende",
    exact: true,
  });
  await expect(sheet).toBeVisible();
  await sheet
    .getByRole("group", { name: "Lo riprende", exact: true })
    .getByRole("button", { name: "Da decidere", exact: true })
    .click();
  fake.failWrites("network");
  await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
  await expect(
    sheet.getByText(
      "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
      { exact: true },
    ),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "foglio-porta-riprende-errore.png");
});

test("dopo «Fatto»: il foglio si chiude e compare «Modifiche salvate»", async ({
  page,
}) => {
  await open(page);
  await main(page)
    .getByRole("button", { name: "Cambia chi lo porta", exact: true })
    .click();
  const sheet = page.getByRole("dialog", {
    name: "Chi porta e chi riprende",
    exact: true,
  });
  await sheet
    .getByRole("group", { name: "Lo porta", exact: true })
    .getByRole("button", { name: "Marco", exact: true })
    .click();
  await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(rowOf(page, "impegno-riga-porta")).toContainText("Marco");
  await expect(
    statusMessages(page).filter({ hasText: "Modifiche salvate" }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "dopo-fatto-porta-riprende.png");
});

// --- «Cambia chi lo vede» --------------------------------------------------------

test("foglio «Chi lo vede» (ap1-40) con «Solo io»", async ({ page }) => {
  await open(page, { row: CALL }, { day: "2026-11-19" });
  await main(page)
    .getByRole("button", { name: "Cambia chi lo vede", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Chi lo vede", exact: true }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "foglio-chi-lo-vede.png");
});

test("foglio «Chi lo vede» con «Solo alcune persone»: le pastiglie", async ({
  page,
}) => {
  await open(page, { row: CALL_SELECTED }, { day: "2026-11-19" });
  await main(page)
    .getByRole("button", { name: "Cambia chi lo vede", exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: "Chi lo vede", exact: true });
  await expect(sheet).toBeVisible();
  await expect(
    sheet.getByRole("radio", { name: "Solo alcune persone" }),
  ).toBeChecked();
  await waitForAnimationsToEnd(page);
  await shot(page, "foglio-chi-lo-vede-alcune.png");
});

// --- «Chi lo vede» di un impegno che si ripete (#833) -------------------------------

const visibilitySheet = (page: Page) =>
  page.getByRole("dialog", { name: "Chi lo vede", exact: true });

/** The Call «Solo io» of `cb1-04`, repeating every Thursday (the «Cambia» of «Chi lo vede» is there). */
const CALL_RIPETE: FakeRow = {
  ...CALL,
  recurrence: "weekly",
  recurrence_weekdays: [4],
  recurrence_until: "2027-03-18",
};

/** «Cambia chi lo vede», then «Tutti in casa» (a change to save). */
async function askWhichTimes(page: Page) {
  await main(page)
    .getByRole("button", { name: "Cambia chi lo vede", exact: true })
    .click();
  const sheet = visibilitySheet(page);
  await expect(sheet).toBeVisible();
  await sheet.getByRole("radio", { name: "Tutti in casa" }).check();
  await waitForAnimationsToEnd(page);
  return sheet;
}

test("foglio «Chi lo vede» di un impegno che si ripete", async ({ page }) => {
  await open(page, { row: CALL_RIPETE }, { day: "2026-11-19" });
  const sheet = await askWhichTimes(page);
  await expect(
    sheet.getByRole("radio", { name: "Tutti in casa" }),
  ).toBeChecked();
  await shot(page, "foglio-chi-lo-vede-ripete.png");
});

test("dialogo «Salvare le modifiche a …?» dopo «Chi lo vede»", async ({
  page,
}) => {
  await open(page, { row: CALL_RIPETE }, { day: "2026-11-19" });
  const sheet = await askWhichTimes(page);
  await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(
    dialog.getByRole("heading", {
      name: "Salvare le modifiche a «Call con Acme»?",
    }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Solo da questa volta in poi" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Tutto l'impegno" }),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Annulla" })).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "dialogo-chi-lo-vede-ripete.png");
});

test("dialogo «Salvare le modifiche a …?» con l'errore", async ({ page }) => {
  await open(page, { row: CALL_RIPETE }, { day: "2026-11-19" });
  // The fake of the page does not know `update_event_visibility`: it fails here.
  await page.route(/\/rest\/v1\/rpc\/update_event_visibility(\?|$)/, (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({
          status: 204,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "POST,OPTIONS",
          },
        })
      : route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify({ code: "XX000", message: "fake failure" }),
        }),
  );
  const sheet = await askWhichTimes(page);
  await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog
    .getByRole("button", { name: "Solo da questa volta in poi" })
    .click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
    { timeout: 20_000 },
  );
  await waitForAnimationsToEnd(page);
  await shot(page, "dialogo-chi-lo-vede-ripete-errore.png");
});

// --- Modifica ---------------------------------------------------------------------

test("foglio «Modifica l'impegno»", async ({ page }) => {
  await open(page);
  await openEdit(page);
  await shot(page, "modulo.png");
});

test("foglio «Modifica l'impegno»: in fondo (autore)", async ({ page }) => {
  await open(page, { row: CENA }, { day: "2026-11-20" });
  await openEdit(page);
  await page
    .getByRole("dialog", { name: "Modifica l'impegno", exact: true })
    .getByLabel("Note")
    .scrollIntoViewIfNeeded();
  await shot(page, "modulo-in-fondo.png");
});

test("foglio «Modifica l'impegno» con i campi bloccati (di un altro)", async ({
  page,
}) => {
  const row: FakeRow = {
    ...CENA,
    title: "Riunione di classe",
    visibility: "busy",
    author_member_id: "a1000000-0000-4000-8000-000000000002",
    location: null,
    notes: null,
  };
  await open(page, { row }, { day: "2026-11-20" });
  await openEdit(page);
  await shot(page, "modulo-bloccato.png");
});

test("foglio «Modifica l'impegno» con gli errori dei campi", async ({
  page,
}) => {
  await open(page);
  await openEdit(page);
  const sheet = page.getByRole("dialog", {
    name: "Modifica l'impegno",
    exact: true,
  });
  await sheet.getByLabel("Titolo").fill("");
  await save(page).click();
  await expect(
    sheet.getByText("Scrivi il titolo dell'impegno.", { exact: true }),
  ).toBeVisible();
  await expect(sheet.getByLabel("Titolo")).toBeFocused();
  await shot(page, "modulo-errori.png");
});

test("dialogo di salvataggio con due scelte", async ({ page }) => {
  await open(page);
  await openEdit(page);
  await page
    .getByRole("dialog", { name: "Modifica l'impegno", exact: true })
    .getByLabel("Titolo")
    .fill("Nuoto");
  await save(page).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Salva solo questo" }),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Annulla" })).toBeFocused();
  await waitForAnimationsToEnd(page);
  await shot(page, "dialogo-salva-due-scelte.png");
});

test("dialogo di salvataggio con una sola scelta", async ({ page }) => {
  await open(page);
  await openEdit(page);
  await page
    .getByRole("dialog", { name: "Modifica l'impegno", exact: true })
    .getByRole("group", { name: "Chi", exact: true })
    .getByRole("button", { name: /Tommaso/ })
    .click();
  await save(page).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Salva solo questo" }),
  ).toHaveCount(0);
  await waitForAnimationsToEnd(page);
  await shot(page, "dialogo-salva-una-scelta.png");
});

test("dialogo di salvataggio con l'errore", async ({ page }) => {
  const fake = await open(page);
  await openEdit(page);
  await page
    .getByRole("dialog", { name: "Modifica l'impegno", exact: true })
    .getByLabel("Titolo")
    .fill("Nuoto");
  await save(page).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  fake.failWrites("network");
  await dialog.getByRole("button", { name: "Salva solo questo" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
  );
  await waitForAnimationsToEnd(page);
  await shot(page, "dialogo-salva-errore.png");
});

test("dopo il salvataggio di un impegno singolo: dettaglio riletto e «Modifiche salvate»", async ({
  page,
}) => {
  await open(page, { row: CENA }, { day: "2026-11-20" });
  await openEdit(page);
  await page
    .getByRole("dialog", { name: "Modifica l'impegno", exact: true })
    .getByLabel("Titolo")
    .fill("Cena da Marta e Luca");
  await save(page).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Cena da Marta e Luca",
  );
  await expect(
    statusMessages(page).filter({ hasText: "Modifiche salvate" }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "dopo-salvataggio.png");
});

// --- Elimina ----------------------------------------------------------------------

test("dialogo di eliminazione di un impegno che si ripete (cb1-03)", async ({
  page,
}) => {
  await open(page);
  await main(page)
    .getByRole("button", { name: "Elimina l'impegno", exact: true })
    .click();
  const dialog = page.getByRole("alertdialog");
  await expect(
    dialog.getByRole("heading", { name: "Eliminare «Nuoto Sofia»?" }),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Annulla" })).toBeFocused();
  await waitForAnimationsToEnd(page);
  await shot(page, "dialogo-elimina-ripete.png");
});

test("dialogo di eliminazione di un impegno che non si ripete", async ({
  page,
}) => {
  await open(page, { row: CENA }, { day: "2026-11-20" });
  await main(page)
    .getByRole("button", { name: "Elimina l'impegno", exact: true })
    .click();
  await expect(
    page
      .getByRole("alertdialog")
      .getByRole("heading", { name: "Eliminare «Cena da Marta»?" }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "dialogo-elimina-singolo.png");
});

test("dopo «Solo mercoledì 18»: il messaggio «Eliminato …» con «Annulla»", async ({
  page,
}) => {
  const fake = await open(page);
  await main(page)
    .getByRole("button", { name: "Elimina l'impegno", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Solo mercoledì 18", exact: true })
    .click();
  await expect(page).toHaveURL(/\/calendario\?settimana=/);
  const toast = statusMessages(page).filter({ hasText: "Eliminato" });
  await expect(toast).toBeVisible();
  await expect(toast).toContainText(
    "Eliminato mercoledì 18 novembre: Nuoto Sofia.",
  );
  await expect(toast.getByRole("button", { name: "Annulla" })).toBeVisible();
  // «Annulla» goes back: nothing is sent.
  await page.mouse.move(0, 0);
  await expect(toast).toHaveScreenshot("messaggio-eliminato.png");
  await toast.getByRole("button", { name: "Annulla" }).click();
  expect(
    fake.writes().filter((write) => write.name === "delete_event_occurrence"),
  ).toEqual([]);
});

// --- loading, error and gone ------------------------------------------------------

test("caricamento", async ({ page }) => {
  await open(page, { reads: "slow" }, { ready: false });
  await expect(page.getByTestId("impegno-scheletro")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("Caricamento in corso")).toBeAttached();
  await shot(page, "caricamento.png");
});

test("«Questo impegno non c'è più»", async ({ page }) => {
  await open(page, { reads: "missing" }, { ready: false });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Questo impegno non c'è più",
  );
  await shot(page, "non-c-e-piu.png");
});

test("errore di lettura", async ({ page }) => {
  await open(page, { reads: "error" }, { ready: false });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Questa pagina non si è caricata",
    { timeout: 20_000 },
  );
  await shot(page, "errore.png");
});

// --- measures of #830 and the low window ----------------------------------------------

test("misure #830: titolo, «Modifica», «Cambia», «Indicazioni»", async ({
  page,
}, testInfo) => {
  await open(page);
  const phone = (page.viewportSize()?.width ?? 0) < 900;
  const box = async (locator: ReturnType<Page["locator"]>) => {
    const rect = await locator.boundingBox();
    expect(rect).not.toBeNull();
    return rect!;
  };
  const title = await box(page.getByRole("heading", { level: 1 }));
  const changes = [
    await box(
      main(page).getByRole("button", {
        name: "Cambia chi lo porta",
        exact: true,
      }),
    ),
    await box(main(page).getByRole("link", { name: /^Indicazioni per/ })),
  ];
  const rows = await box(page.locator(".impegno__righe").first());
  // The numbers of the run, for the report of the visual tester.
  testInfo.annotations.push({
    type: "misure",
    description: JSON.stringify({ title, changes }),
  });
  for (const change of changes) {
    // cb1-01: «Cambia» and «Indicazioni» end at the margin (x = 366 at 390 px).
    const edge = Math.round(change.x + change.width);
    expect(edge).toBe(Math.round(rows.x + rows.width));
    if (phone) expect(edge).toBe(366);
  }
  if (phone) {
    // cb1-01: the box of the title starts at y = 72 (the letters sit at y = 90
    // in the table and in the page).
    expect(Math.round(title.y)).toBe(72);
  } else {
    const modify = await box(
      main(page).getByRole("button", { name: "Modifica", exact: true }),
    );
    const column = await box(page.getByTestId("impegno-dettaglio"));
    expect(Math.round(modify.x + modify.width)).toBe(
      Math.round(column.x + column.width),
    );
  }
});

test("«Questo impegno non c'è più»: icona quieta e testo senza rientro", async ({
  page,
}) => {
  await open(page, { reads: "missing" }, { ready: false });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Questo impegno non c'è più",
  );
  const colors = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-inchiostro-2)";
    document.body.append(probe);
    const quiet = getComputedStyle(probe).color;
    probe.remove();
    const icon = document.querySelector(".errore-pagina__icona");
    return { quiet, icon: icon ? getComputedStyle(icon).color : null };
  });
  expect(colors.icon).toBe(colors.quiet);
  // No side padding of 16 px: the text starts at the margin of the page.
  const gone = page.getByRole("alert").filter({
    has: page.getByRole("heading", { name: "Questo impegno non c'è più" }),
  });
  await expect(gone).toHaveCSS("padding-left", "0px");
  await expect(gone).toHaveCSS("padding-right", "0px");
});

test("finestra bassa 1280×500: forma del telefono, stesso padding in alto", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "una sola volta");
  await page.setViewportSize({ width: 1280, height: 500 });
  await open(page);
  await expect(page.getByRole("main")).toHaveCSS("padding-top", "8px");
  await shot(page, "scheda-finestra-bassa.png", true);
});

test("finestra bassa 1280×500: eliminare un impegno che si ripete è il foglio", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "una sola volta");
  await page.setViewportSize({ width: 1280, height: 500 });
  await open(page);
  await main(page)
    .getByRole("button", { name: "Elimina l'impegno", exact: true })
    .click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toHaveClass(/\bfoglio\b/);
  await expect(dialog.getByRole("button", { name: "Annulla" })).toBeFocused();
  await waitForAnimationsToEnd(page);
  await shot(page, "dialogo-elimina-ripete-finestra-bassa.png");
});
