import { expect, test, type Page } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";

// #797: pieces shared by A13 · Il tuo Nest (#546), on the gallery of
// `/design-system`: «Invita una persona» in the computer bar (CA-1) and the
// classes of the block A13 (CA-2).

const tid = (page: Page, id: string) => page.getByTestId(id);

test.beforeEach(async ({ page }) => {
  await page.goto("/design-system");
  await waitHydrated(tid(page, "ds-riga-persona"));
});

test("CA-1: «Invita una persona» è un pulsante primario piccolo nella barra del computer", async ({
  page,
}, info) => {
  const button = tid(page, "ds-barra-invita").getByRole("button", {
    name: "Invita una persona",
  });
  if (info.project.name === "mobile") {
    await expect(button).toBeHidden();
    return;
  }
  await expect(button).toBeVisible();
  await expect(button).toHaveClass(/btn-primary/);
  await expect(button).toHaveClass(/btn--piccolo/);
  await expect(button).toHaveClass(/pulsante-barra/);
  await expect(button).toHaveAttribute("aria-haspopup", "dialog");
  await expect(button.locator("svg.icona")).toHaveCount(1);
  // It sits with the other actions of the bar, after «Cerca» and the bell.
  const actions = tid(page, "ds-barra-invita").locator(".barra-alto__azioni");
  await expect(actions.locator("> button")).toHaveCount(1);
  const search = await actions.locator(".campo-cerca-barra").boundingBox();
  const bell = await actions.getByRole("link").last().boundingBox();
  const own = await button.boundingBox();
  expect(own!.x).toBeGreaterThan(search!.x + search!.width);
  expect(own!.x).toBeGreaterThanOrEqual(bell!.x + bell!.width);
  // Small primary button: control height, not the big one.
  expect(own!.height).toBeLessThan(48);
});

test("CA-1: nella testata del telefono il pulsante manca e resta lo slot vuoto", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "phone header only");
  const root = tid(page, "ds-barra-invita");
  // The whole computer bar is hidden on the phone.
  await expect(root.getByTestId("barra-alto")).toBeHidden();
  await expect(
    root.getByRole("button", { name: "Invita una persona" }),
  ).toBeHidden();
  // The slot of the phone header keeps its place, empty and not read.
  const slot = root.locator(".barra-alto__azione-stretta .barra__vuoto");
  await expect(slot).toHaveCount(1);
  await expect(slot).toHaveAttribute("aria-hidden", "true");
  await expect(slot).toBeEmpty();
  await expect(
    root.locator(".barra-alto__azione-stretta").getByRole("button"),
  ).toHaveCount(0);
  await expect(
    root.locator(".barra-alto__azione-stretta").getByRole("link"),
  ).toHaveCount(0);
});

test("CA-1: sul computer lo slot vuoto della testata non occupa spazio e non c'è un secondo pulsante", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "computer bar only");
  const root = tid(page, "ds-barra-invita");
  await expect(
    root.locator(".barra-alto__azione-stretta .barra__vuoto"),
  ).toBeHidden();
  await expect(
    root.getByRole("button", { name: "Invita una persona" }),
  ).toHaveCount(1);
});

test("CA-1: gli altri usi di BarAction non cambiano (nessun pulsante senza la variante)", async ({
  page,
}) => {
  await expect(
    tid(page, "ds-barra-sottotitolo").getByRole("button", {
      name: "Invita una persona",
    }),
  ).toHaveCount(0);
});

test("CA-2: spaziature del blocco A13", async ({ page }) => {
  const root = tid(page, "ds-nest-a13");
  const actions = root.locator(".nest__invito-azioni");
  await expect(actions).toHaveCSS("column-gap", "24px");
  await expect(actions).toHaveCSS("margin-top", "12px");
  await expect(root.locator(".nest__nota")).toHaveCSS("margin-top", "8px");
  await expect(root.locator(".nest__vuoto")).toHaveText(
    "Nessun animale, per ora.",
  );
  await expect(root.locator(".nest__fondo")).toHaveCSS(
    "border-top-width",
    "1px",
  );
});

test("CA-2: segno del link dentro il campo del messaggio", async ({ page }) => {
  const root = tid(page, "ds-invito-messaggio");
  const mark = root.locator(".invito-messaggio__segno");
  await expect(mark).toBeVisible();
  await expect(mark).toHaveCSS("position", "absolute");
  const box = await root.locator("textarea").boundingBox();
  const markBox = await mark.boundingBox();
  expect(markBox!.y).toBeGreaterThan(box!.y);
  expect(markBox!.y + markBox!.height).toBeLessThanOrEqual(
    box!.y + box!.height,
  );
});

test("CA-2: «Annulla l'invito» sta sulla stessa riga di «Manda di nuovo», a 24 px (decisione #797)", async ({
  page,
}) => {
  // Same on the phone and on the computer (comment of the decision of 20/12).
  const actions = tid(page, "ds-nest-a13").locator(".nest__invito-azioni");
  const again = actions.getByRole("button", {
    name: "Manda di nuovo",
    exact: true,
  });
  const cancel = actions.getByRole("button", {
    name: "Annulla l'invito",
    exact: true,
  });
  await expect(again).toBeVisible();
  await expect(cancel).toBeVisible();
  const a = (await again.boundingBox())!;
  const c = (await cancel.boundingBox())!;
  // One row: the vertical centers match.
  expect(Math.abs(a.y + a.height / 2 - (c.y + c.height / 2))).toBeLessThan(2);
  expect(c.x).toBeGreaterThan(a.x + a.width);
  expect(Math.round(c.x - (a.x + a.width))).toBeGreaterThanOrEqual(24);
  // The sentence comes after the buttons.
  const note = (await tid(page, "ds-nest-a13")
    .locator(".nest__nota")
    .boundingBox())!;
  expect(note.y).toBeGreaterThanOrEqual(a.y + a.height);
});

test("CA-2: l'invito in attesa ha riga, due comandi e frase, nell'ordine", async ({
  page,
}) => {
  const invite = tid(page, "ds-nest-a13").locator(".nest__invito");
  await expect(invite.getByText("Giorgia", { exact: true })).toBeVisible();
  await expect(invite.locator(".nest__nota")).toContainText(
    "Finché Giorgia non entra non vede niente.",
  );
  const row = (await invite.getByRole("list").boundingBox())!;
  const buttons = (await invite.locator(".nest__invito-azioni").boundingBox())!;
  const note = (await invite.locator(".nest__nota").boundingBox())!;
  expect(buttons.y).toBeGreaterThanOrEqual(row.y + row.height);
  expect(note.y).toBeGreaterThanOrEqual(buttons.y + buttons.height);
});

test("CA-2: stato vuoto «Nessun animale, per ora.» in colore secondario e con il titolo del gruppo", async ({
  page,
}) => {
  const root = tid(page, "ds-nest-a13");
  const empty = root.locator(".nest__vuoto");
  await expect(empty).toHaveText("Nessun animale, per ora.");
  await expect(empty).toHaveCSS("margin-top", "0px");
  await expect(empty).toHaveCSS("padding-top", "16px");
  await expect(
    root.getByRole("heading", { name: "Animali", exact: true }),
  ).toBeVisible();
});

test("CA-2: gruppi con distanza per telefono e computer", async ({
  page,
}, info) => {
  const groups = tid(page, "ds-nest-a13").locator(".nest__gruppo");
  // Phone: space-8 (32). Computer (900+ and 600+ high): space-12 (48).
  const expected = info.project.name === "mobile" ? "32px" : "48px";
  await expect(groups.nth(1)).toHaveCSS("margin-top", expected);
});

test("CA-2: righe in fondo con filo e distanza dal gruppo", async ({
  page,
}, info) => {
  const bottom = tid(page, "ds-nest-a13").locator(".nest__fondo");
  await expect(bottom).toHaveCSS("border-top-style", "solid");
  await expect(bottom).toHaveCSS(
    "margin-top",
    info.project.name === "mobile" ? "32px" : "40px",
  );
  await expect(
    bottom.getByRole("link", { name: "Impostazioni del Nest" }),
  ).toBeVisible();
});

test("CA-2: foglio di invito con «Manda l'invito» a tutta larghezza e nota", async ({
  page,
}) => {
  const footer = page.locator(".invito-foglio__piede");
  const button = footer.getByRole("button", {
    name: "Manda l'invito",
    exact: true,
  });
  await expect(button).toBeVisible();
  const f = (await footer.boundingBox())!;
  const b = (await button.boundingBox())!;
  expect(Math.abs(b.width - f.width)).toBeLessThanOrEqual(1);
  await expect(footer.locator(".invito-foglio__nota")).toHaveText(
    "Il link vale 7 giorni e per una persona sola.",
  );
  await expect(footer).toHaveCSS("row-gap", "12px");
});

test("CA-2: il segno «link dell'invito» non si può modificare né è letto due volte", async ({
  page,
}) => {
  const root = tid(page, "ds-invito-messaggio");
  const mark = root.locator(".invito-messaggio__segno");
  await expect(mark).toHaveCSS("pointer-events", "none");
  await expect(mark).toHaveCSS("user-select", "none");
  await expect(mark.getByText("link dell'invito")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  // The text field stays editable and the mark does not take the typing.
  const field = root.getByLabel("Il tuo messaggio");
  await field.fill("Ciao");
  await expect(field).toHaveValue("Ciao");
  await expect(mark).toBeVisible();
});

test("CA-2: le classi dei punti 2-4 esistono nel blocco A13 di components.css", async ({
  page,
}) => {
  const wanted = [
    ".pagina--nest",
    ".nest",
    ".nest__gruppo",
    ".nest__vuoto",
    ".nest__invito-azioni",
    ".nest__nota",
    ".nest__riquadro",
    ".nest__riquadro-azioni",
    ".nest__cresce",
    ".nest__fondo",
    ".nest__scheletro",
    ".nest__scheletro-riga",
    ".membro",
    ".membro__in-casa",
    ".membro__nota",
    ".membro__togli",
    ".membro__scheletro",
    ".invito-foglio__titolo",
    ".invito-foglio__frase",
    ".invito-foglio__piede",
    ".invito-foglio__nota",
    ".invito-messaggio__segno",
  ];
  const missing = await page.evaluate((selectors) => {
    const found = new Set<string>();
    const visit = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSStyleRule) {
          for (const part of rule.selectorText.split(",")) {
            found.add(part.trim().split(/[\s>+~:]/)[0] ?? "");
            found.add(part.trim());
          }
        } else if ("cssRules" in rule) {
          visit((rule as CSSGroupingRule).cssRules);
        }
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        visit(sheet.cssRules);
      } catch {
        // cross-origin sheet: not ours
      }
    }
    return selectors.filter((s) => !found.has(s));
  }, wanted);
  expect(missing).toEqual([]);
});

test("CA-2: la colonna di /nest da 768 a 899 px è di 640 e centrata", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "needs a resizable window");
  await page.setViewportSize({ width: 800, height: 900 });
  const nest = tid(page, "ds-nest-a13");
  await expect(nest).toHaveCSS("max-width", "640px");
  await expect(nest).toHaveCSS("margin-left", /^(?!0px)/);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(nest).toHaveCSS("max-width", "none");
});

test("CA-2: la galleria mostra gli esempi A13 a 390 e 1280 px senza scorrimento orizzontale", async ({
  page,
}) => {
  // The computer bar is drawn only with the computer shape: on the phone the
  // example is present but hidden (see the CA-1 test of the phone header).
  for (const id of ["ds-nest-a13", "ds-invito-messaggio"]) {
    await expect(tid(page, id)).toBeVisible();
  }
  await expect(tid(page, "ds-barra-invita")).toHaveCount(1);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("CA-1: la variante primaria compare solo nel suo esempio, non negli altri esempi di barra", async ({
  page,
}) => {
  // The gallery is public and has no household data (nothing to isolate
  // between households A and B): the check is that the variant does not leak
  // into the other bar examples.
  for (const id of ["ds-barra-sottotitolo", "ds-barra-sottotitolo-lungo"]) {
    await expect(
      tid(page, id).getByRole("button", { name: "Invita una persona" }),
    ).toHaveCount(0);
    await expect(
      tid(page, id).locator(".pulsante-barra, .barra-alto__azioni > button"),
    ).toHaveCount(0);
  }
});
