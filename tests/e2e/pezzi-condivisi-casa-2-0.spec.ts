import { expect, test, type Page } from "@playwright/test";
import { ICON_PATHS } from "../../src/components/ui/Icon/icon-paths";
import { withPendingInfo } from "../../src/lib/casa-info";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces of Casa 2.0 (#813, S1–S7) for A8 Da fare (#541), then A7 and
// A9: group title, row with the tick, circle of 28, quick field in two
// forms, the + that turns into a cross, the frame of the computer, the N
// key, the two new icons and the token `--size-colonna-casa`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

async function openGallery(page: Page, width: number, height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto("/design-system?casa-2-0=1");
  await expect(page.locator("#casa-2-0")).toBeAttached();
  await waitHydrated(page.getByTestId("ds-casa-piu-bottone"));
}

const tid = (page: Page, id: string) => page.getByTestId(id);

test("icone list-checks e alarm-clock nello sprite e nei percorsi", async ({
  page,
}) => {
  await openGallery(page, 1280);
  for (const name of ["list-checks", "alarm-clock"]) {
    expect(ICON_PATHS).toHaveProperty(name);
    await expect(page.locator(`svg.sprite-icone #i-${name}`)).toHaveCount(1);
  }
  await expect(page.locator("svg.sprite-icone symbol")).toHaveCount(
    Object.keys(ICON_PATHS).length,
  );
});

test("token --size-colonna-casa: 296 px", async ({ page }) => {
  await openGallery(page, 1280);
  const width = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.width = "var(--size-colonna-casa)";
    document.body.append(probe);
    const value = probe.getBoundingClientRect().width;
    probe.remove();
    return value;
  });
  expect(width).toBe(296);
});

test("withPendingInfo: in coda alla riga, da sola con la maiuscola, senza rete invariata", () => {
  expect(withPendingInfo("Entro venerdì", true)).toBe(
    "Entro venerdì · in attesa di connessione",
  );
  expect(withPendingInfo(undefined, true)).toBe("In attesa di connessione");
  expect(withPendingInfo("  ", true)).toBe("In attesa di connessione");
  expect(withPendingInfo("Entro venerdì", false)).toBe("Entro venerdì");
  expect(withPendingInfo(undefined, false)).toBeUndefined();
});

test("S1 titoletto: h3 600 nel colore secondario, letto «Laura 3 da fare»", async ({
  page,
}) => {
  await openGallery(page, 390);
  const heading = tid(page, "ds-titoletto").getByRole("heading", {
    level: 3,
  });
  await expect(heading).toHaveText("Laura · 3 da fare");
  const style = await heading.evaluate((element) => {
    const css = getComputedStyle(element);
    return {
      weight: css.fontWeight,
      size: css.fontSize,
      margin: css.marginTop,
    };
  });
  expect(style.weight).toBe("600");
  expect(style.size).toBe("15px");
  expect(style.margin).toBe("0px");
});

test("S3 Avatar pila: 28 px", async ({ page }) => {
  await openGallery(page, 390);
  const box = await tid(page, "ds-avatar-pila")
    .locator(".avatar")
    .boundingBox();
  expect(box?.width).toBe(28);
  expect(box?.height).toBe(28);
});

test("S2 righe con la spunta: 72 con due righe, spunta a sinistra e pallino a destra, titolo fatto a 400", async ({
  page,
}) => {
  await openGallery(page, 390);
  const row = tid(page, "ds-casa-riga-principale");
  const rowBox = await row.boundingBox();
  expect(rowBox?.height).toBe(72);
  const check = row.getByRole("checkbox");
  const checkBox = await check.boundingBox();
  const avatar = await row.locator(".avatar").boundingBox();
  expect(avatar?.width).toBe(28);
  // tick on the left, circle on the right, both inside the row
  expect(checkBox!.x).toBeLessThan(avatar!.x);
  expect(avatar!.x + avatar!.width).toBeLessThanOrEqual(
    rowBox!.x + rowBox!.width + 0.5,
  );
  // the title is a button that opens the edit, with the name «Modifica: …»
  await expect(
    row.getByRole("button", { name: "Modifica: Chiamare l'idraulico" }),
  ).toBeVisible();
  const title = row.locator(".riga-lista__titolo");
  expect(await title.evaluate((e) => getComputedStyle(e).fontWeight)).toBe(
    "600",
  );
  // ticking turns the row into a done one: title at 400
  await waitHydrated(check);
  await check.click();
  await expect(check).toHaveAttribute("aria-checked", "true");
  expect(await title.evaluate((e) => getComputedStyle(e).fontWeight)).toBe(
    "400",
  );
});

test("S2 riga senza id: titolo come testo, nessun pulsante; privata con lucchetto; scaduta rossa", async ({
  page,
}) => {
  await openGallery(page, 390);
  const waiting = tid(page, "ds-casa-riga-attesa");
  // only the tick: the title of a thing not saved yet is not a button
  await expect(waiting.getByRole("button")).toHaveCount(0);
  await expect(waiting.getByRole("checkbox")).toHaveCount(1);
  await expect(waiting.locator(".riga-lista__info")).toHaveText(
    "In attesa di connessione",
  );
  const privateRow = tid(page, "ds-casa-riga-privata");
  await expect(privateRow.locator(".riga-lista__lucchetto")).toBeVisible();
  const late = tid(page, "ds-casa-riga-scaduta").locator(".riga-lista__info");
  await expect(late).toHaveText("Scaduta ieri");
  const color = await late.evaluate((e) => getComputedStyle(e).color);
  const alert = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-allerta)";
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  expect(color).toBe(alert);
});

test("S2 testo lungo: va a capo, spunta e pallino restano ai lati, nessun scorrimento laterale", async ({
  page,
}) => {
  await openGallery(page, 390);
  const row = tid(page, "ds-casa-riga-lunga");
  const rowBox = await row.boundingBox();
  const title = await row.locator(".riga-lista__titolo").boundingBox();
  expect(title!.height).toBeGreaterThan(24 * 1.5);
  const avatar = await row.locator(".avatar").boundingBox();
  const check = await row.getByRole("checkbox").boundingBox();
  expect(avatar!.x).toBeGreaterThan(title!.x + title!.width - 1);
  expect(check!.x + check!.width).toBeLessThanOrEqual(title!.x + 1);
  expect(rowBox!.height).toBeGreaterThan(72);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test("S4 campo del telefono: alto 56, senza + dentro, segnaposto «Cosa c'è da fare?»", async ({
  page,
}) => {
  await openGallery(page, 390);
  const field = tid(page, "ds-casa-campo-telefono");
  expect((await field.boundingBox())?.height).toBe(56);
  await expect(field.locator("svg")).toHaveCount(0);
  const input = field.getByRole("textbox", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });
  await expect(input).toHaveAttribute("placeholder", "Cosa c'è da fare?");
});

test("S4 campo del computer: alto 48, + a sinistra, tasto N che sparisce con il fuoco", async ({
  page,
}) => {
  await openGallery(page, 1280);
  const field = tid(page, "ds-casa-campo-computer");
  expect((await field.boundingBox())?.height).toBe(48);
  await expect(field.locator("svg.campo-rapido-2__piu")).toHaveCount(1);
  const key = field.locator(".tasto.tasto--accanto");
  await expect(key).toHaveText("N");
  const input = field.getByRole("textbox", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });
  await waitHydrated(input);
  // Like the other keys of the frame: seen with a mouse, hidden on touch
  await page.evaluate(() => {
    document.documentElement.dataset.gesto = "tocco";
    delete document.documentElement.dataset.tastiera;
  });
  await expect(key).toBeHidden();
  await page.evaluate(() => {
    document.documentElement.dataset.gesto = "puntatore";
  });
  await expect(key).toBeVisible();
  await input.focus();
  await expect(key).toBeHidden();
  await expect(input).toHaveAttribute("aria-keyshortcuts", "N");
});

test("S2 testo nascosto «, tocca a Marco»: fuori dal pulsante, nell'albero di accessibilità", async ({
  page,
}) => {
  await openGallery(page, 390);
  const row = tid(page, "ds-casa-riga-principale");
  const button = row.getByRole("button", {
    name: "Modifica: Chiamare l'idraulico",
    exact: true,
  });
  await expect(button).toBeVisible();
  // not inside the button, whose aria-label would replace it
  await expect(button.locator(".visivamente-nascosto")).toHaveCount(0);
  const text = row.locator(".riga-lista__testo");
  await expect(text.locator("> .visivamente-nascosto")).toHaveText(
    ", tocca a Marco",
  );
  const tree = await text.ariaSnapshot();
  // (the snapshot is YAML: the apostrophe is written twice)
  expect(tree).toMatch(/button "Modifica: Chiamare l'+idraulico"/);
  expect(tree).toContain(", tocca a Marco");
});

test("S2 due persone: due pallini da 28 affiancati, nell'ordine dato, senza sovrapposizione", async ({
  page,
}) => {
  await openGallery(page, 390);
  const row = tid(page, "ds-casa-riga-due");
  const circles = row.locator(".avatar");
  await expect(circles).toHaveCount(2);
  await expect(circles.nth(0)).toHaveText("L");
  await expect(circles.nth(1)).toHaveText("M");
  const a = await circles.nth(0).boundingBox();
  const b = await circles.nth(1).boundingBox();
  expect(a!.width).toBe(28);
  expect(b!.width).toBe(28);
  expect(b!.x - (a!.x + a!.width)).toBe(12);
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(1);
  const rowBox = await row.boundingBox();
  expect(b!.x + b!.width).toBeLessThanOrEqual(rowBox!.x + rowBox!.width + 0.5);
});

test("S6 IconButton expanded senza +: una sola icona, nessuna ×", async ({
  page,
}) => {
  await openGallery(page, 390);
  const button = tid(page, "ds-casa-espanso-altro").getByRole("button", {
    name: "Mostra le cose fatte",
    exact: true,
  });
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button.locator("svg")).toHaveCount(1);
  await expect(button.locator(".icona--chiudi")).toHaveCount(0);
});

test("mouse sulla riga con la spunta e sulle voci di Casa: --color-carta-2; voce scelta --color-premuto", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name === "mobile",
    "il mouse non c'è sul telefono",
  );
  await openGallery(page, 1280);
  const colorOf = (variable: string) =>
    page.evaluate((name) => {
      const probe = document.createElement("span");
      probe.style.backgroundColor = `var(${name})`;
      document.body.append(probe);
      const value = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return value;
    }, variable);
  const carta2 = await colorOf("--color-carta-2");
  const premuto = await colorOf("--color-premuto");
  const row = tid(page, "ds-casa-riga-principale");
  await row.getByRole("button", { name: /Modifica/ }).hover();
  await expect(row).toHaveCSS("background-color", carta2);
  const links = tid(page, "ds-casa-cornice").getByRole("link");
  await expect(links.nth(1)).toHaveCSS("background-color", premuto);
  await links.nth(0).hover();
  await expect(links.nth(0)).toHaveCSS("background-color", carta2);
  // the square of the icon stays --color-carta-2 in the chosen entry too
  await expect(links.nth(1).locator(".casa-voce__icona")).toHaveCSS(
    "background-color",
    carta2,
  );
});

test("S6 + che ruota in ×: aria-expanded cambia, il nome no; Invio aggiunge e lascia il fuoco; Esc chiude e riporta il fuoco sul +", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openGallery(page, 390);
  const plus = tid(page, "ds-casa-piu-bottone");
  await expect(plus).toHaveAttribute("aria-label", "Aggiungi una cosa da fare");
  await expect(plus).toHaveAttribute("aria-expanded", "false");
  await expect(plus).toHaveAttribute("aria-controls", "ds-casa-campo");
  await plus.click();
  await expect(plus).toHaveAttribute("aria-expanded", "true");
  await expect(plus).toHaveAttribute("aria-label", "Aggiungi una cosa da fare");
  const input = page
    .locator("#ds-casa-campo")
    .getByRole("textbox", { name: "Aggiungi una cosa da fare", exact: true });
  await expect(input).toBeFocused();
  // the sign turns by 45 degrees: the matrix of a quarter-eighth turn
  await expect
    .poll(async () =>
      plus
        .locator(".icona--apri")
        .evaluate((element) => getComputedStyle(element).transform),
    )
    .toBe("matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, 0)");
  await input.fill("Chiamare il fabbro");
  await input.press("Enter");
  await expect(tid(page, "ds-casa-piu-aggiunte")).toHaveText(
    "Aggiunte: Chiamare il fabbro",
  );
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await input.press("Escape");
  await expect(plus).toBeFocused();
  await expect(plus).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#ds-casa-campo")).toHaveCount(0);
});

test("S6 con movimento ridotto: nessuna rotazione, il segno passa a ×", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openGallery(page, 390);
  const plus = tid(page, "ds-casa-piu-bottone");
  await expect(plus.locator(".icona--apri")).toBeVisible();
  await expect(plus.locator(".icona--chiudi")).toBeHidden();
  await plus.click();
  await expect(plus).toHaveAttribute("aria-expanded", "true");
  await expect(plus.locator(".icona--apri")).toBeHidden();
  await expect(plus.locator(".icona--chiudi")).toBeVisible();
});

test("S5 cornice a 1280: voci in 296, filo, lista in 546; la voce scelta ha aria-current", async ({
  page,
}) => {
  await openGallery(page, 1280);
  const frame = tid(page, "ds-casa-cornice").locator(".casa-cornice");
  const nav = frame.getByRole("navigation", {
    name: "Sezioni di Casa",
    exact: true,
  });
  await expect(nav).toBeVisible();
  const links = nav.getByRole("link");
  await expect(links).toHaveCount(4);
  await expect(links.nth(1)).toHaveAttribute("aria-current", "page");
  await expect(links.nth(0)).not.toHaveAttribute("aria-current", /.+/);
  const navBox = await nav.boundingBox();
  expect(navBox?.width).toBe(296);
  const rowBox = await links.nth(1).boundingBox();
  expect(rowBox?.height).toBeGreaterThanOrEqual(68);
  const list = await frame.locator(".casa-cornice__lista").boundingBox();
  const line = await frame.locator(".casa-cornice__filo").boundingBox();
  expect(line?.width).toBe(1);
  expect(list!.x - (line!.x + line!.width)).toBe(32);
  expect(line!.x - (navBox!.x + navBox!.width)).toBe(32);
  expect(list!.width).toBeLessThanOrEqual(600);
  const titles = await links.locator(".casa-voce__titolo").allTextContents();
  expect(titles).toEqual(["Spesa", "Da fare", "Scadenze", "Liste da riusare"]);
});

test("S5 cornice a 390: solo la lista, il menu delle voci non c'è", async ({
  page,
}) => {
  await openGallery(page, 390);
  const nav = tid(page, "ds-casa-cornice").getByRole("navigation", {
    name: "Sezioni di Casa",
    exact: true,
  });
  await expect(nav).toBeHidden();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test("S5 caricamento e senza rete: sottotitoli a scheletro e avviso «Sei senza rete.» in cima alla lista", async ({
  page,
}) => {
  await openGallery(page, 1280);
  const frame = tid(page, "ds-casa-cornice-senza-rete");
  await expect(frame.locator(".casa-voce__scheletro")).toHaveCount(3);
  const alert = frame.locator(".avviso");
  await expect(alert).toContainText("Sei senza rete.");
  await expect(alert).toContainText(
    "Puoi continuare a spuntare e ad aggiungere: parte tutto appena torna la connessione.",
  );
  await expect(alert.getByRole("button")).toHaveCount(0);
  await expect(
    frame.locator(".riga-lista__info").filter({ hasText: "Sabato" }),
  ).toHaveText("Sabato · in attesa di connessione");
});

test("S7 tasto N: porta il fuoco nel campo; non da un campo; compare nell'elenco di «?»", async ({
  page,
}) => {
  await openGallery(page, 1280);
  // The first field marked with the key in the page is the one that answers.
  const field = tid(page, "ds-casa-campo-computer").getByRole("textbox", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });
  await waitHydrated(field);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("n");
  await expect(field).toBeFocused();
  // the letter is not typed in the field
  await expect(field).toHaveValue("");
  // from a field the key is a letter like the others: it is written
  await page.keyboard.press("n");
  await expect(field).toHaveValue("n");
  await expect(field).toBeFocused();
  await field.evaluate((element) => (element as HTMLInputElement).blur());
  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Aggiungi una cosa da fare");
});

test("S7 tasto N con un foglio aperto: il fuoco non si sposta", async ({
  page,
}) => {
  await openGallery(page, 1280);
  const field = tid(page, "ds-casa-campo-computer").getByRole("textbox");
  await waitHydrated(field);
  await page.evaluate(() => {
    const layer = document.createElement("div");
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-label", "Prova");
    document.body.append(layer);
  });
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("n");
  await expect(field).not.toBeFocused();
});

test("S7 tasto N con le scorciatoie spente: non fa niente", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("single-letter-shortcuts", "off");
  });
  await openGallery(page, 1280);
  const field = tid(page, "ds-casa-campo-computer").getByRole("textbox");
  await waitHydrated(field);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("n");
  await expect(field).not.toBeFocused();
});

test("S7 con il pulsante «Nuovo» nella barra: N preme il pulsante e non va al campo", async ({
  page,
}) => {
  await openGallery(page, 1280);
  const field = tid(page, "ds-casa-campo-computer").getByRole("textbox");
  await waitHydrated(field);
  await page.evaluate(() => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Nuovo";
    button.setAttribute("data-azione-barra", "");
    button.id = "prova-barra";
    button.addEventListener("click", () => {
      button.dataset.premuto = "si";
    });
    document.body.prepend(button);
  });
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("n");
  await expect(page.locator("#prova-barra")).toHaveAttribute(
    "data-premuto",
    "si",
  );
  await expect(field).not.toBeFocused();
});
