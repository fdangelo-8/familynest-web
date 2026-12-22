import Module from "node:module";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { ICON_PATHS } from "../../src/components/ui/Icon/icon-paths";
import {
  getBarConfig,
  getDesktopBarConfig,
  hasAppRoute,
} from "../../src/lib/app-routes";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for A15 · Liste desideri (#548), issue #865: date column of a
// row (R4), head of a person with the 56 px circle (R5), quiet label (R6),
// still box with an icon (R7), value row with help and outside link (R8), five
// icons (R9), the detail route and `shareOrCopy` in `src/lib/share.ts`.
// Gallery of `/design-system`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const tid = (page: Page, id: string) => page.getByTestId(id);

// Files of `src/` loaded from a test import each other with the `@/` alias,
// which Node does not know: map it to `src/` once, before the first import.
type ModuleLoader = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
};
let aliasReady = false;
function mapSrcAlias() {
  if (aliasReady) return;
  aliasReady = true;
  const loader = Module as unknown as ModuleLoader;
  const original = loader._resolveFilename;
  loader._resolveFilename = function (request, ...rest) {
    const target = request.startsWith("@/")
      ? join(process.cwd(), "src", request.slice(2))
      : request;
    return original.call(this, target, ...rest);
  };
}

const CHILD = "0b9d8f3e-2c1a-4f6e-8a47-6d2c1b7e9a10";
const IDEA = "7c1e4d2a-9b3f-4a58-8e60-1f2a3b4c5d6e";

test.describe("galleria", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/design-system");
    await expect(page.locator("#liste-desideri")).toBeAttached();
    await waitHydrated(tid(page, "ds-riga-persona"));
  });

  test("R4: la colonna della data ha giorno breve sopra e numero sotto, larga almeno 40", async ({
    page,
  }) => {
    const row = tid(page, "ds-riga-data").getByRole("listitem").first();
    await expect(row).toContainText("ven");
    await expect(row).toContainText("24");
    await expect(row).toContainText("Compleanno di Sofia");
    const date = row.locator(".riga-lista__data");
    const day = date.locator(".riga-lista__data-giorno");
    const number = date.locator(".riga-lista__data-numero");
    await expect(day).toHaveCSS("font-weight", "400");
    await expect(number).toHaveCSS("font-weight", "700");
    await expect(number).toHaveCSS("font-variant-numeric", "tabular-nums");
    await expect(date).toHaveCSS("text-align", "center");
    const dayBox = await day.boundingBox();
    const numberBox = await number.boundingBox();
    expect(dayBox && numberBox && dayBox.y < numberBox.y).toBe(true);
    const box = await date.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(40);
    // A still row: the title is 600 anyway
    await expect(row.locator(".riga-lista__titolo")).toHaveCSS(
      "font-weight",
      "600",
    );
  });

  test("R5: la testa media ha il pallino da 56 e lo tiene in alto", async ({
    page,
  }) => {
    const head = tid(page, "ds-testa-media");
    const avatar = head.locator(".avatar");
    await expect(avatar).toHaveCSS("width", "56px");
    await expect(avatar).toHaveCSS("height", "56px");
    await expect(head).toHaveCSS("align-items", "start");
    // Line under the name 15/20 (--text-corpo-forte-*), not 17/25
    const under = head.locator(".testa-persona__sotto");
    await expect(under).toHaveCSS("font-size", "15px");
    await expect(under).toHaveCSS("line-height", "20px");
    const box = await avatar.boundingBox();
    expect(box?.width).toBe(56);
  });

  test("R6: «Prenotato» quieta ha fondo grigio chiaro, testo secondario, 600 e 24 di altezza", async ({
    page,
  }) => {
    const tag = tid(page, "ds-etichetta-quieta").locator(".etichetta--quieta");
    await expect(tag).toHaveCount(2);
    const first = tag.first();
    await expect(first).toHaveText("Prenotato");
    await expect(first).toHaveCSS("font-weight", "600");
    await expect(first).toHaveCSS("font-size", "12px");
    const box = await first.boundingBox();
    expect(box?.height).toBe(24);
    // Not the base label: its white background is not seen on a white page
    const background = await first.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    const pageBackground = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor,
    );
    expect(background).not.toBe(pageBackground);
    // Inside the row the label stays between the text and the arrow
    const row = tid(page, "ds-etichetta-quieta").getByRole("link", {
      name: /Il libro dei dinosauri/,
    });
    await expect(row.locator(".riga-lista__freccia")).toHaveCount(1);
  });

  test("R7: il riquadro con l'icona ha due colonne e l'icona sulla prima riga", async ({
    page,
  }) => {
    const box = tid(page, "ds-riquadro-icona");
    await expect(box).toHaveCSS("padding-top", "16px");
    await expect(box).toHaveCSS("column-gap", "12px");
    // Text 14/20 (--text-piccolo-*), correction of 20/12 to the specification
    const sentence = box.locator(".riquadro-nest__testo");
    await expect(sentence).toHaveCSS("font-size", "14px");
    await expect(sentence).toHaveCSS("line-height", "20px");
    const icon = box.locator("svg.icona");
    const text = box.locator(".riquadro-nest__testo");
    const iconBox = await icon.boundingBox();
    const textBox = await text.boundingBox();
    expect(iconBox?.width).toBe(24);
    expect(iconBox && textBox && Math.abs(iconBox.y - textBox.y) <= 1).toBe(
      true,
    );
    expect(iconBox && textBox && iconBox.x + 24 < textBox.x).toBe(true);
  });

  test("R8: la riga di aiuto sta sotto il valore e «Apri» è un link esterno con il suo nome", async ({
    page,
  }) => {
    const rows = tid(page, "ds-valori-aiuto");
    const own = rows.getByRole("listitem").first();
    const help = own.locator(".riga-dato__aiuto");
    await expect(help).toHaveText("Non si vede dal link.");
    await expect(help).toHaveCSS("font-size", "13px");
    await expect(help).toHaveCSS("font-weight", "400");
    const valueBox = await own.locator(".riga-dato__valore").boundingBox();
    const helpBox = await help.boundingBox();
    expect(
      valueBox && helpBox && helpBox.y >= valueBox.y + valueBox.height - 1,
    ).toBe(true);
    // No action on that row
    await expect(own.getByRole("button")).toHaveCount(0);
    await expect(own.getByRole("link")).toHaveCount(0);

    const open = rows.getByRole("link", {
      name: "Apri Esselunga, si apre in una nuova scheda",
      exact: true,
    });
    await expect(open).toHaveText("Apri");
    await expect(open).toHaveAttribute("target", "_blank");
    await expect(open).toHaveAttribute("rel", "noopener noreferrer nofollow");
    await expect(open).toHaveAttribute("href", "https://www.esselunga.it/");
    const box = await open.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  });

  test("R9: le cinque icone nuove sono nello sprite una volta sola", async ({
    page,
  }) => {
    for (const name of ["share", "book", "shirt", "volleyball", "star"]) {
      expect(ICON_PATHS, name).toHaveProperty(name);
      await expect(
        page.locator(`svg.sprite-icone #i-${name}`),
        name,
      ).toHaveCount(1);
    }
    await expect(
      tid(page, "ds-icone-desideri").locator("svg.icona"),
    ).toHaveCount(5);
    await expect(page.locator("svg.sprite-icone symbol")).toHaveCount(
      Object.keys(ICON_PATHS).length,
    );
  });
});

test.describe("ValueRow «Apri»: indirizzi non ammessi", () => {
  // The component is rendered on the server with the given address: the link
  // must exist only for http and https (R8, reviewer's suggestion on #897).
  const render = async (openHref: string) => {
    mapSrcAlias();
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { ValueRow } = await import("../../src/components/ui/List/List");
    return renderToStaticMarkup(
      createElement(ValueRow, {
        label: "Dove",
        value: "Negozio",
        action: "open",
        openHref,
        openLabel: "Apri Negozio, si apre in una nuova scheda",
      }),
    );
  };

  for (const href of [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,<p>x</p>",
    "/liste-desideri",
    "../figli",
    "www.esselunga.it",
    "//esselunga.it",
    " https://www.esselunga.it/",
    "",
  ]) {
    test(`R8: «Apri» con «${href}» non mostra nessun link`, async () => {
      const html = await render(href);
      expect(html).toContain("Negozio");
      expect(html).not.toContain("<a ");
      expect(html).not.toContain("href=");
      expect(html).not.toContain("<button");
    });
  }

  for (const href of ["https://www.esselunga.it/", "http://example.test/a"]) {
    test(`R8: «Apri» con «${href}» mostra il link esterno sicuro`, async () => {
      const html = await render(href);
      expect(html).toContain(`href="${href}"`);
      expect(html).toContain('target="_blank"');
      expect(html).toContain('rel="noopener noreferrer nofollow"');
    });
  }
});

test.describe("galleria: riga scelta (#1016)", () => {
  test("PS-4: la prima riga è scelta con aria-current=true, la seconda no", async ({
    page,
  }) => {
    await page.goto("/design-system");
    await waitHydrated(tid(page, "ds-riga-persona"));
    const rows = tid(page, "ds-riga-corrente").locator(".riga-lista--avatar");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveClass(/riga-lista--corrente/);
    await expect(rows.nth(1)).not.toHaveClass(/riga-lista--corrente/);
    await expect(rows.nth(0).locator("a")).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(rows.nth(1).locator("a")).not.toHaveAttribute(
      "aria-current",
      /.*/,
    );
  });
});

test.describe("rotta e Spazi", () => {
  test("la rotta dell'idea ha la freccia verso la Lista, Spazi acceso e niente barra in basso", () => {
    const path = `/figli/${CHILD}/lista-desideri/${IDEA}`;
    const phone = getBarConfig(path);
    expect(phone.kind).toBe("detail");
    expect(phone.kind === "detail" && phone.fallback).toBe(
      `/figli/${CHILD}/lista-desideri`,
    );
    // On a computer the idea is a panel over the list (A15 part 3, #1012): the
    // bar has no arrow and keeps the page's action.
    const desktop = getDesktopBarConfig(path);
    expect(desktop.back).toBeUndefined();
    expect(desktop.desktopAction).toBe(true);
    expect(desktop.titleHidden).toBe(true);
  });

  test("un indirizzo dell'idea con un id che non è un uuid non è una rotta", () => {
    expect(hasAppRoute("/figli/x/lista-desideri/y")).toBe(false);
    expect(hasAppRoute(`/figli/${CHILD}/lista-desideri/${IDEA}`)).toBe(true);
  });
});

test("Spazi: la voce delle liste dei desideri porta a /liste-desideri", async () => {
  // The row appears when the page exists (A15): until then it is not drawn,
  // and the address it will use is the one of the catalogue.
  mapSrcAlias();
  const { SPACE_CATALOG } = await import("../../src/components/spazi/model");
  const entry = SPACE_CATALOG.find((space) => space.id === "wishlists");
  expect(entry?.href).toBe("/liste-desideri");
});

test.describe("shareOrCopy (src/lib/share.ts)", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const withNavigator = (value: unknown) =>
    Object.defineProperty(globalThis, "navigator", {
      value,
      configurable: true,
      writable: true,
    });
  test.afterEach(() => {
    if (original) Object.defineProperty(globalThis, "navigator", original);
  });

  test("condivide con il solo indirizzo", async () => {
    const calls: unknown[] = [];
    withNavigator({ share: async (data: unknown) => calls.push(data) });
    const { shareOrCopy } = await import("../../src/lib/share");
    expect(await shareOrCopy("https://example.test/a")).toBe("shared");
    expect(calls).toEqual([{ url: "https://example.test/a" }]);
  });

  test("chiudere il foglio non è un errore e non copia", async () => {
    let copied = false;
    withNavigator({
      share: async () => {
        throw new DOMException("closed", "AbortError");
      },
      clipboard: {
        writeText: async () => {
          copied = true;
        },
      },
    });
    const { shareOrCopy } = await import("../../src/lib/share");
    expect(await shareOrCopy("https://example.test/a")).toBe("aborted");
    expect(copied).toBe(false);
  });

  test("senza condivisione copia; senza appunti fallisce", async () => {
    const written: string[] = [];
    withNavigator({
      clipboard: { writeText: async (text: string) => written.push(text) },
    });
    const { shareOrCopy } = await import("../../src/lib/share");
    expect(await shareOrCopy("https://example.test/b")).toBe("copied");
    expect(written).toEqual(["https://example.test/b"]);
    withNavigator({});
    expect(await shareOrCopy("https://example.test/b")).toBe("failed");
  });
});
