import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "@playwright/test";
import { BarIconLink } from "../../src/components/ui/AppFrame/IconLinks";

// Shared pieces of A10 Notifiche (#543, #972): the written link of the phone
// header (N6) and the classes N2, N3 and N4 of `components.css`. No browser.

test.describe("link scritto nella testata del telefono (N6)", () => {
  test("con `text`: a.btn-link col testo visibile e il resto del nome nascosto, senza aria-label", () => {
    const html = renderToStaticMarkup(
      createElement(BarIconLink, {
        href: "/impostazioni/notifiche",
        icon: "settings-2",
        label: "Impostazioni delle notifiche",
        text: "Impostazioni",
      }),
    );
    expect(html).toBe(
      '<a class="btn-link" href="/impostazioni/notifiche">Impostazioni<span class="visivamente-nascosto"> delle notifiche</span></a>',
    );
  });

  test("senza `text`: l'icona di oggi, col nome scritto come azione", () => {
    const html = renderToStaticMarkup(
      createElement(BarIconLink, {
        href: "/impostazioni/notifiche",
        icon: "settings-2",
        label: "Impostazioni delle notifiche",
      }),
    );
    expect(html).toContain('class="btn-icona"');
    expect(html).toContain('aria-label="Impostazioni delle notifiche"');
    expect(html).not.toContain("btn-link");
  });

  test("un nome che non comincia col testo non aggiunge niente di nascosto", () => {
    const html = renderToStaticMarkup(
      createElement(BarIconLink, {
        href: "/x",
        icon: "settings-2",
        label: "Altro",
        text: "Impostazioni",
      }),
    );
    expect(html).not.toContain("visivamente-nascosto");
  });
});

test.describe("classi di Notifiche A10 (N2, N3, N4)", () => {
  const css = readFileSync("src/app/components.css", "utf8");
  const start = css.indexOf("NOTIFICHE · A10 (#543, #972)");
  // From the end of the comment that opens the block to the next section.
  const from = css.indexOf("*/", start) + 2;
  const next = css.indexOf("/* ====", from);
  const block = css.slice(from, next === -1 ? undefined : next);

  test("ci sono tutte le classi della specifica", () => {
    for (const name of [
      ".riepilogo-casa",
      ".riepilogo-casa__titolo",
      ".riepilogo-casa__sotto",
      ".riepilogo-casa__righe",
      ".riepilogo-casa__riga",
      ".riepilogo-casa__icona",
      ".riepilogo-casa__testo",
      ".riepilogo-casa__freccia",
      ".righe-notifiche",
      ".notifica",
      ".notifica__icona",
      ".notifica__corpo",
      ".notifica__titolo",
      ".notifica__sotto",
      ".notifica__etichetta",
      ".notifica__punto",
      ".notifica__azioni",
      ".notifica--da-leggere",
      ".notifica--esce",
      ".notifiche-vuoto",
      ".notifiche-vuoto__icona",
      ".notifiche-vuoto__titolo",
      ".notifiche-vuoto__frase",
    ]) {
      expect(block, name).toContain(`${name} `);
    }
  });

  test("solo variabili: nessun colore né misura scritti a mano", () => {
    const code = block.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(code).not.toMatch(/\b\d+(\.\d+)?(px|rem|em)\b/);
  });

  test("il mouse solo con (hover: hover); fuoco della riga dentro", () => {
    const code = block.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/^a\.(riepilogo-casa__riga|notifica):hover/m);
    expect(code).toContain("a.riepilogo-casa__riga:focus-visible");
    expect(code).toContain("outline-offset: calc(-1 * var(--border-fuoco))");
  });
});
