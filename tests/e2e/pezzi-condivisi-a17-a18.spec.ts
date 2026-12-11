import { expect, test, type Page } from "@playwright/test";
import { ICON_PATHS } from "../../src/components/ui/Icon/icon-paths";
import {
  getBarConfig,
  getDesktopBarConfig,
  hasAppRoute,
} from "../../src/lib/app-routes";
import {
  DEFAULT_EVENING_DIGEST_TIME,
  EVENING_DIGEST_TIMES,
  isEveningDigestTime,
  isMorningDigestTime,
  toEveningDigestTime,
} from "../../src/lib/digest";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for A17 · Profilo (#550) and A18 · Impostazioni (#551), issue
// #751: one `ValueRow`, `Button aria-label`, `ListRow busy` and `textId`,
// `Toggle busy`, `ChoiceGroup busy`, `Chip tabIndex`, nine icons, the token
// `--size-colonna-media`, the routes of the settings, the title of the bar
// that is not read, the times of the evening summary. What pages show today
// does not change, except the rows `ValueRow` (label 13 px, value 17 px, flush)
// and `ListRow busy`, which now ignores a second tap. The links, the side menu,
// the text of the leave note and the bars of /profilo and /impostazioni stay
// as on main until the small `shared/impostazioni-link`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

async function openGallery(page: Page) {
  await page.goto("/design-system");
  await expect(page.locator("#profilo-impostazioni")).toBeAttached();
  await waitHydrated(page.getByTestId("ds-riga-dato").getByRole("button"));
}

test.describe("galleria", () => {
  test.beforeEach(async ({ page }) => {
    await openGallery(page);
  });

  test("ValueRow con pallino, «Cambia» e foglio: nome a stringa che comincia con il testo visibile", async ({
    page,
  }) => {
    const row = page.getByTestId("ds-riga-dato");
    const change = row.getByRole("button", {
      name: "Cambia Colore",
      exact: true,
    });
    await expect(change).toHaveText("Cambia");
    await expect(change).toHaveAttribute("aria-label", "Cambia Colore");
    await expect(change).toHaveAttribute("aria-haspopup", "dialog");
    // The circle sits before the value, inside the same row of the value.
    const value = row
      .locator(".riga-dato__valore--con-testa")
      .filter({ hasText: "Corallo" });
    await expect(value.locator(".avatar")).toHaveCount(1);
    await change.click();
    await expect(page.getByText("Modifiche: 1", { exact: true })).toBeVisible();
  });

  test("ValueRow con indirizzo: «Cambia Password» è un link; senza azione né valore non c'è nessun pulsante", async ({
    page,
  }) => {
    const row = page.getByTestId("ds-riga-dato");
    const link = row.getByRole("link", {
      name: "Cambia Password",
      exact: true,
    });
    await expect(link).toHaveAttribute("href", "/design-system");
    await expect(link).toHaveText("Cambia");
    // Two rows have an action link or button, the other two do not.
    await expect(row.getByRole("button")).toHaveCount(1);
    await expect(row.getByRole("link")).toHaveCount(1);
    const items = row.locator("li.riga-dato");
    await expect(items).toHaveCount(4);
    await expect(items.nth(1).getByRole("button")).toHaveCount(0);
    await expect(items.nth(1).getByRole("link")).toHaveCount(0);
    // Without a value the row shows only the label.
    await expect(items.nth(3).locator(".riga-dato__etichetta")).toHaveText(
      "Nota",
    );
    await expect(items.nth(3).locator(".riga-dato__valore")).toHaveCount(0);
  });

  test("ValueRow: una sola classe di riga (`riga-dato--2`), etichetta 13 e valore 17, a filo, indirizzo lungo a capo", async ({
    page,
  }) => {
    const row = page.getByTestId("ds-riga-dato").locator("li.riga-dato").nth(1);
    await expect(row).toHaveClass(/riga-dato--2/);
    const look = await row.evaluate((el) => {
      const label = el.querySelector(".riga-dato__etichetta")!;
      const value = el.querySelector(".riga-dato__valore")!;
      const cs = getComputedStyle(el);
      return {
        label: getComputedStyle(label).fontSize,
        value: getComputedStyle(value).fontSize,
        weight: getComputedStyle(value).fontWeight,
        paddingLeft: cs.paddingLeft,
        paddingRight: cs.paddingRight,
        overflow: el.scrollWidth - el.clientWidth,
      };
    });
    expect(look).toEqual({
      label: "13px",
      value: "17px",
      weight: "400",
      paddingLeft: "0px",
      paddingRight: "0px",
      overflow: 0,
    });
  });

  test("ValueRow: misure del disegno a 390 px (riga con il pallino 73, di testo 71, solo etichetta 64)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    const items = page.getByTestId("ds-riga-dato").locator("li.riga-dato");
    const measure = (index: number) =>
      items.nth(index).evaluate((el) => {
        const box = el.getBoundingClientRect();
        const label = el.querySelector(".riga-dato__etichetta");
        const value = el.querySelector(".riga-dato__valore");
        const avatar = el.querySelector(".avatar");
        const rect = (n: Element | null) => n?.getBoundingClientRect() ?? null;
        // Box of the written text (not of the line box), as the visual tester.
        const textRect = (n: Element) => {
          const range = document.createRange();
          range.selectNodeContents(n);
          return range.getBoundingClientRect();
        };
        const valueText = el.querySelector(".riga-dato__valore-testo");
        return {
          height: box.height,
          labelTop: label ? textRect(label).top - box.top : null,
          labelToValue:
            label && value
              ? value.getBoundingClientRect().top -
                label.getBoundingClientRect().top
              : null,
          valueToEnd: valueText
            ? box.bottom - textRect(valueText).bottom
            : null,
          avatarTop: rect(avatar) ? rect(avatar)!.top - box.top : null,
          avatarToEnd: rect(avatar) ? box.bottom - rect(avatar)!.bottom : null,
        };
      });
    // The tester reads the ink: 1.5 px below the top of the label's text box
    // and 2 px above the bottom of the value's text box. Design: label top
    // 17.5 px under the rule (text box 16), value bottom 16 px above the next
    // rule (text box 14).
    // «Colore» with the circle: 73 px, label top 17 px (text box 15.5), circle
    // ~13.5 px from the rule below.
    const withCircle = await measure(0);
    expect(withCircle.height).toBeGreaterThanOrEqual(72.5);
    expect(withCircle.height).toBeLessThanOrEqual(73.5);
    expect(Math.abs(withCircle.labelTop! - 15.5)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(withCircle.avatarToEnd! - 13.5)).toBeLessThanOrEqual(0.5);
    // «Password» with text and action: 71 px, 2 px more between label and
    // value than the plain 18 px line of the label.
    const text = await measure(2);
    expect(Math.abs(text.height - 71)).toBeLessThanOrEqual(0.5);
    expect(text.labelToValue).toBe(20);
    expect(Math.abs(text.labelTop! + 1.5 - 17.5)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(text.valueToEnd! + 2 - 16)).toBeLessThanOrEqual(0.5);
    // «Nota», label only: 64 px, untouched.
    const labelOnly = await measure(3);
    expect(labelOnly.height).toBe(64);
  });

  test("Button con aria-label: il testo visibile resta «Modifica», il nome è «Modifica Soprannome»", async ({
    page,
  }) => {
    const button = page
      .getByTestId("ds-bottone-nome")
      .getByRole("button", { name: "Modifica Soprannome", exact: true });
    await expect(button).toHaveText("Modifica");
    await expect(button).toHaveAttribute("aria-label", "Modifica Soprannome");
  });

  test("ListRow busy: il tocco su «Esporta i miei dati» non chiama onClick, quello sull'altra riga sì", async ({
    page,
  }) => {
    const rows = page.getByTestId("ds-riga-occupata").getByRole("button");
    await rows.filter({ hasText: "Esporta i miei dati" }).click();
    await expect(page.getByText("Tocchi: 0", { exact: true })).toBeVisible();
    await rows.filter({ hasText: "Privacy" }).click();
    await expect(page.getByText("Tocchi: 1", { exact: true })).toBeVisible();
  });

  test("ListRow busy: aria-busy, spinner al posto della freccia, nessuno stile nuovo sull'altra riga", async ({
    page,
  }) => {
    const rows = page.getByTestId("ds-riga-occupata").getByRole("button");
    const busy = rows.filter({ hasText: "Esporta i miei dati" });
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await expect(busy.locator(".spinner")).toHaveCount(1);
    await expect(busy.locator(".riga-lista__freccia")).toHaveCount(0);
    const idle = rows.filter({ hasText: "Privacy" });
    await expect(idle).not.toHaveAttribute("aria-busy", /.*/);
    await expect(idle.locator(".spinner")).toHaveCount(0);
    await expect(idle.locator(".riga-lista__freccia")).toHaveCount(1);
  });

  test("ListRow textId e Toggle busy: l'interruttore descrive la riga e dice che sta salvando", async ({
    page,
  }) => {
    const area = page.getByTestId("ds-riga-interruttore");
    const line = area.locator("#ds-riga-interruttore-testo");
    await expect(line).toHaveText("Quello che tocca a te");
    await expect(line).toHaveClass(/riga-lista__info/);
    const busy = area.getByRole("switch", { name: "Subito", exact: true });
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await expect(busy).toHaveAccessibleDescription("Quello che tocca a te");
    const idle = area.getByRole("switch", {
      name: "Silenzio di notte",
      exact: true,
    });
    await expect(idle).not.toHaveAttribute("aria-busy", /.*/);
    await expect(idle).toHaveAccessibleDescription("Dalle 22:00 alle 7:00");
  });

  test("ChoiceGroup busy: aria-busy sul gruppo, le schede restano uguali", async ({
    page,
  }) => {
    const group = page.getByRole("radiogroup", {
      name: "Aspetto",
      exact: true,
    });
    await expect(group).toHaveAttribute("aria-busy", "true");
    await expect(group.getByRole("radio")).toHaveCount(3);
    // The other groups of the gallery are not busy.
    await expect(page.getByTestId("ds-scelte-schede")).not.toHaveAttribute(
      "aria-busy",
      /.*/,
    );
  });

  test("Chip tabIndex: solo la pastiglia scelta è nell'ordine del Tab, le altre a -1", async ({
    page,
  }) => {
    const radios = page
      .getByTestId("ds-pastiglie-radio-roving")
      .getByRole("radio");
    await expect(radios).toHaveCount(3);
    await expect(radios.nth(0)).toHaveAttribute("tabindex", "0");
    await expect(radios.nth(1)).toHaveAttribute("tabindex", "-1");
    await expect(radios.nth(2)).toHaveAttribute("tabindex", "-1");
    await radios.nth(2).click();
    await expect(radios.nth(2)).toHaveAttribute("aria-checked", "true");
    await expect(radios.nth(2)).toHaveAttribute("tabindex", "0");
    await expect(radios.nth(0)).toHaveAttribute("tabindex", "-1");
    // Without the prop nothing changes: the chips of the other gallery
    // examples have no `tabindex` at all.
    await expect(
      page
        .getByRole("radiogroup", { name: "Si ripete", exact: true })
        .getByRole("radio")
        .first(),
    ).not.toHaveAttribute("tabindex", /.*/);
  });

  test("le nove icone nuove sono nello sprite e nella galleria", async ({
    page,
  }) => {
    const names = [
      "smartphone",
      "inbox",
      "bell-off",
      "circle-check",
      "zap",
      "shield-check",
      "file-text",
      "shopping-cart",
      "trash-2",
    ];
    for (const name of names) {
      expect(ICON_PATHS, name).toHaveProperty(name);
      await expect(
        page.locator(`svg.sprite-icone #i-${name}`),
        name,
      ).toHaveCount(1);
    }
    await expect(
      page.getByTestId("ds-icone-profilo-impostazioni").locator("svg.icona"),
    ).toHaveCount(names.length);
    await expect(page.locator("svg.sprite-icone symbol")).toHaveCount(
      Object.keys(ICON_PATHS).length,
    );
  });

  test("barra da computer: il titolo di una pagina sotto /impostazioni si legge, senza aria-hidden", async ({
    page,
  }) => {
    // `titleHidden` has no route yet: the small `shared/impostazioni-link`
    // turns it on for `/impostazioni`, with its own test.
    const read = page
      .getByTestId("ds-barra-impostazioni-aspetto")
      .locator("p.barra-alto__titolo");
    await expect(read).toHaveText("Impostazioni");
    await expect(read).not.toHaveAttribute("aria-hidden", /.*/);
  });
});

test("token --size-colonna-media: 600 px", async ({ page }) => {
  await page.goto("/design-system");
  const value = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.width = "var(--size-colonna-media)";
    document.body.append(probe);
    const width = getComputedStyle(probe).width;
    probe.remove();
    return width;
  });
  expect(value).toBe("600px");
});

test("rotte sotto /impostazioni: freccia sul telefono, titolo da computer; /profilo e /impostazioni non cambiano", () => {
  // /profilo (A17, #787): the phone bar has only the arrow, the computer bar
  // has no «Indietro» (the mockup wins).
  expect(getBarConfig("/profilo")).toEqual({
    kind: "detail",
    fallback: "/nest",
  });
  expect(getDesktopBarConfig("/profilo").back).toBe(undefined);
  // /impostazioni (A18): its title is the h1 of the page, so the bar has none
  // on the phone and the one of the computer is not read.
  expect(getBarConfig("/impostazioni")).toEqual({
    kind: "detail",
    fallback: "/nest",
  });
  expect(getDesktopBarConfig("/impostazioni")).toMatchObject({
    title: "Impostazioni",
    titleHidden: true,
  });
  for (const path of ["aspetto", "privacy", "informazioni", "notifiche"]) {
    expect(getBarConfig(`/impostazioni/${path}`), path).toEqual({
      kind: "detail",
      fallback: "/impostazioni",
    });
    expect(getDesktopBarConfig(`/impostazioni/${path}`).titleHidden).toBe(
      undefined,
    );
    expect(hasAppRoute(`/impostazioni/${path}`), path).toBe(true);
  }
  // Under Notifiche the arrow leads back to Notifiche, on the phone and on a
  // computer.
  for (const path of ["ricezione", "sintesi"]) {
    expect(getBarConfig(`/impostazioni/notifiche/${path}`), path).toEqual({
      kind: "detail",
      fallback: "/impostazioni/notifiche",
    });
    expect(getDesktopBarConfig(`/impostazioni/notifiche/${path}`).back).toBe(
      "/impostazioni/notifiche",
    );
    expect(hasAppRoute(`/impostazioni/notifiche/${path}`), path).toBe(true);
  }
  expect(hasAppRoute("/impostazioni/inesistente")).toBe(false);
  // The gear of /notifiche leads to the notification settings page.
  expect(getBarConfig("/notifiche")).toMatchObject({
    link: { href: "/impostazioni/notifiche" },
  });
});

test("orari del riepilogo della sera: ogni quarto d'ora dalle 7:00 alle 21:45", () => {
  expect(EVENING_DIGEST_TIMES).toHaveLength(60);
  expect(EVENING_DIGEST_TIMES[0]).toBe("07:00");
  expect(EVENING_DIGEST_TIMES[1]).toBe("07:15");
  expect(EVENING_DIGEST_TIMES.at(-1)).toBe("21:45");
  expect(DEFAULT_EVENING_DIGEST_TIME).toBe("19:00");
  expect(toEveningDigestTime("19:00:00")).toBe("19:00");
  expect(toEveningDigestTime("21:45")).toBe("21:45");
  expect(toEveningDigestTime("22:00")).toBe("19:00");
  expect(toEveningDigestTime("19:10")).toBe("19:00");
  expect(toEveningDigestTime(null)).toBe("19:00");
  expect(isEveningDigestTime("07:00")).toBe(true);
  expect(isEveningDigestTime("06:45")).toBe(false);
  expect(isEveningDigestTime("21:50")).toBe(false);
  // The morning ones (06:00 to 10:00) keep their own check.
  expect(isMorningDigestTime("06:00")).toBe(true);
  expect(isMorningDigestTime("10:00")).toBe(true);
  expect(isMorningDigestTime("10:15")).toBe(false);
});
