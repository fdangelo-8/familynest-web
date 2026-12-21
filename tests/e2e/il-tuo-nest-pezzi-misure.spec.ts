import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { getBarConfig, getDesktopBarConfig } from "../../src/lib/app-routes";
import type { ListRowProps } from "../../src/components/ui/List/List";
import { waitHydrated } from "../fixtures/esplora";

// #618: measures of the pieces on the gallery. What stays to the visual tester
// is listed in the description of the PR.

const tid = (page: Page, id: string) => page.getByTestId(id);

function css(locator: Locator, property: string) {
  return locator.evaluate(
    (el, prop) => getComputedStyle(el).getPropertyValue(prop),
    property,
  );
}

/** Computed value of an expression (`var(--color-premuto)`), seen from an element. */
function resolve(locator: Locator, expression: string, property = "color") {
  return locator.evaluate(
    (el, [expr, prop]) => {
      const probe = document.createElement("span");
      probe.style.display = "block";
      probe.style.setProperty(prop as string, expr as string);
      el.appendChild(probe);
      const value = getComputedStyle(probe).getPropertyValue(prop as string);
      probe.remove();
      return value;
    },
    [expression, property],
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/design-system");
  await waitHydrated(tid(page, "ds-riga-persona"));
});

test.describe("C4 · tessere del Nest", () => {
  for (const width of [1280, 1040]) {
    test(`CA-23: a ${width} px quattro tessere in riga, larghezze uguali, distanza 16`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      const grid = tid(page, "ds-tessere-nest");
      const links = grid.getByRole("link");
      await expect(links).toHaveCount(4);
      const boxes = await links.evaluateAll((nodes) =>
        nodes.map((n) => {
          const r = n.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width };
        }),
      );
      expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1);
      for (const box of boxes) {
        expect(Math.abs(box.w - boxes[0]!.w)).toBeLessThanOrEqual(1);
      }
      const space4 = Number.parseFloat(
        await resolve(grid, "var(--space-4)", "width"),
      );
      expect(space4).toBe(16);
      for (let i = 1; i < 4; i += 1) {
        const gap = boxes[i]!.x - (boxes[i - 1]!.x + boxes[i - 1]!.w);
        expect(Math.abs(gap - space4)).toBeLessThanOrEqual(1);
      }
      // One link per tile; the circle, the name and the line start at the left.
      const first = links.first();
      const circle = await first.locator(".avatar").boundingBox();
      const name = await first.locator(".tessera__titolo").boundingBox();
      expect(Math.abs(circle!.x - name!.x)).toBeLessThanOrEqual(1);
    });
  }

  test("CA-24: la tessera in attesa ha il bordo tratteggiato, non è un link e non prende il fuoco", async ({
    page,
  }) => {
    const pending = tid(page, "ds-tessera-attesa");
    await expect(pending).toHaveCSS("border-top-style", "dashed");
    expect(await css(pending, "border-top-width")).toBe(
      await resolve(pending, "var(--border-sottile)", "width"),
    );
    expect(await css(pending, "border-top-color")).toBe(
      await resolve(pending, "var(--color-filo-campo)", "color"),
    );
    await expect(pending.getByRole("link")).toHaveCount(0);
    expect(await pending.evaluate((el) => el.tabIndex)).toBe(-1);
  });

  test("CA-25: la tessera link ha l'anello del fuoco e il fondo premuto con il mouse", async ({
    page,
  }) => {
    const link = tid(page, "ds-tessere-nest").getByRole("link").first();
    await link.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS("outline-style", "solid");
    expect(await css(link, "outline-color")).toBe(
      await resolve(link, "var(--color-fuoco)", "color"),
    );
    await link.hover();
    const pressed = await resolve(
      link,
      "var(--color-premuto)",
      "background-color",
    );
    // The background fades in: wait for the end of the transition.
    await expect
      .poll(() => css(link, "background-color"), { timeout: 3000 })
      .toBe(pressed);
  });
});

test.describe("C6 · sottotitolo della barra", () => {
  test("CA-28: subito dopo il titolo, a 16 px, 400, colore secondario", async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "solo con la forma del computer",
    );
    const bar = tid(page, "ds-barra-sottotitolo");
    const title = bar
      .locator(".barra-alto__testa > .barra-alto__titolo")
      .first();
    const sub = bar.locator("p.barra-alto__sotto");
    await expect(sub).toHaveAttribute("id", "barra-alto-sotto");
    await expect(sub).not.toHaveAttribute("aria-hidden", /.*/);
    expect(await css(sub, "color")).toBe(
      await resolve(sub, "var(--color-inchiostro-2)", "color"),
    );
    // The line comes right after the title in the same container.
    expect(
      await title.evaluate((el) => el.nextElementSibling?.className),
    ).toContain("barra-alto__sotto");
    const t = (await title.boundingBox())!;
    const s = (await sub.boundingBox())!;
    expect(Math.abs(s.x - (t.x + t.width) - 16)).toBeLessThanOrEqual(1);
  });

  test("CA-30: una riga di 120 caratteri si vede tutta, va sotto il titolo e la barra cresce", async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "solo con la forma del computer",
    );
    await page.setViewportSize({ width: 900, height: 800 });
    const long = tid(page, "ds-barra-sottotitolo-lungo");
    const sub = long.locator("p.barra-alto__sotto");
    expect((await sub.innerText()).length).toBeGreaterThanOrEqual(120);
    expect(await css(sub, "text-overflow")).not.toBe("ellipsis");
    expect(await sub.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    const title = (await long
      .locator(".barra-alto__testa > .barra-alto__titolo")
      .first()
      .boundingBox())!;
    const text = (await sub.boundingBox())!;
    expect(text.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
    const normal = await tid(page, "ds-barra-sottotitolo")
      .getByTestId("barra-alto")
      .boundingBox();
    const tall = await long.getByTestId("barra-alto").boundingBox();
    expect(tall!.height).toBeGreaterThan(normal!.height);
  });

  test("#876 CA-1: il titolo della barra di /nest è aria-hidden", async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "solo con la forma del computer",
    );
    const title = tid(page, "ds-barra-sottotitolo")
      .locator(".barra-alto__testa > .barra-alto__titolo")
      .first();
    await expect(title).toHaveText("Il tuo Nest");
    await expect(title).toHaveAttribute("aria-hidden", "true");
  });

  test("#876 CA-2: il caricamento è uno scheletro nascosto, senza testo né id", async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "solo con la forma del computer",
    );
    const bar = tid(page, "ds-barra-sottotitolo-caricamento");
    const skeleton = bar.getByTestId("barra-alto-sotto-scheletro");
    await expect(skeleton).toHaveAttribute("aria-hidden", "true");
    await expect(skeleton).toHaveClass(/skeleton/);
    await expect(skeleton).toHaveText("");
    await expect(skeleton).not.toHaveAttribute("id", /.*/);
    await expect(bar.locator("p.barra-alto__sotto")).toHaveCount(0);
    const box = (await skeleton.boundingBox())!;
    expect(Math.abs(box.width - 240)).toBeLessThanOrEqual(1);
  });

  test("#876: a 1280 px la riga sta sulla linea del titolo e si stringe prima «Cerca»", async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "solo con la forma del computer",
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    // With «Invita una persona» in the bar, as on the page.
    const bar = tid(page, "ds-barra-invita");
    const title = (await bar
      .locator(".barra-alto__testa > .barra-alto__titolo")
      .first()
      .boundingBox())!;
    const sub = (await bar.locator("p.barra-alto__sotto").boundingBox())!;
    // Same line: the line does not go under the title.
    expect(sub.y).toBeLessThan(title.y + title.height);
  });

  for (const width of [1280, 1100, 1000]) {
    test(`#876: a ${width} px «Cerca» si stringe fino al minimo prima che la riga vada a capo`, async ({
      page,
    }, info) => {
      test.skip(
        info.project.name !== "desktop",
        "solo con la forma del computer",
      );
      await page.setViewportSize({ width, height: 800 });
      const bar = tid(page, "ds-barra-invita");
      const title = (await bar
        .locator(".barra-alto__testa > .barra-alto__titolo")
        .first()
        .boundingBox())!;
      const sub = (await bar.locator("p.barra-alto__sotto").boundingBox())!;
      const search = (await bar.locator(".campo-cerca-barra").boundingBox())!;
      const min = await bar
        .locator(".campo-cerca-barra")
        .evaluate((el) => parseFloat(getComputedStyle(el).minWidth));
      const wrapped = sub.y >= title.y + title.height - 1;
      if (wrapped) {
        // The line goes under the title only with «Cerca» at its minimum.
        const sizes = await bar
          .locator(
            ".barra-alto, .barra-alto__testa, .barra-alto__azioni, .barra-alto__azioni > *",
          )
          .evaluateAll((els) =>
            els.map(
              (el) =>
                `${el.className || el.tagName}:${el.getBoundingClientRect().width}:${getComputedStyle(el).contain}:${getComputedStyle(el).display}`,
            ),
          );
        expect(search.width, sizes.join(" | ")).toBeLessThanOrEqual(min + 1);
      } else {
        expect(sub.y).toBeLessThan(title.y + title.height);
      }
    });
  }

  test("CA-29: con il telefono o sotto 600 px di altezza il sottotitolo non è nel DOM", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".barra-alto__sotto")).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 560 });
    await expect(page.locator(".barra-alto__sotto")).toHaveCount(0);
  });
});

test.describe("C7 · finestra da computer", () => {
  async function open(page: Page) {
    await tid(page, "ds-finestra-invito").click();
    return page.getByRole("dialog", { name: "Chi vuoi invitare?" });
  }

  test("CA-32 e CA-33: 560 di larghezza, titolo a sinistra, X a destra, piede a due gruppi", async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "solo con la forma del computer",
    );
    const win = await open(page);
    const box = (await win.boundingBox())!;
    expect(Math.abs(box.width - 560)).toBeLessThanOrEqual(1);
    const title = win.getByRole("heading", { level: 2 });
    await expect(title).toHaveCSS("font-weight", "700");
    await expect(title).toHaveCSS("font-size", "18px");
    await expect(title).toHaveCSS("line-height", "24px");
    const close = win.getByRole("button", { name: "Chiudi" });
    expect((await close.boundingBox())!.x).toBeGreaterThan(
      (await title.boundingBox())!.x,
    );
    expect(await css(win, "box-shadow")).toBe(
      await resolve(win, "var(--shadow-finestra)", "box-shadow"),
    );
    // Footer: «Copia il link» on the left, the other two on the right, one row.
    const copy = (await win
      .getByRole("button", { name: "Copia il link" })
      .boundingBox())!;
    const cancel = (await win
      .getByRole("button", { name: "Annulla", exact: true })
      .boundingBox())!;
    const send = (await win
      .getByRole("button", { name: "Manda l'invito" })
      .boundingBox())!;
    expect(
      Math.abs(copy.y + copy.height / 2 - (send.y + send.height / 2)),
    ).toBeLessThanOrEqual(2);
    expect(copy.x).toBeLessThan(cancel.x);
    expect(
      Math.abs(send.x - (cancel.x + cancel.width) - 12),
    ).toBeLessThanOrEqual(1);
    // Esc closes and the focus goes back to the command that opened it.
    await page.keyboard.press("Escape");
    await expect(win).toBeHidden();
    await expect(tid(page, "ds-finestra-invito")).toBeFocused();
  });

  test("CA-34: sul telefono o sotto 600 px di altezza è il foglio dal basso", async ({
    page,
  }) => {
    for (const [width, height] of [
      [390, 844],
      [1280, 560],
    ] as const) {
      await page.setViewportSize({ width, height });
      const win = await open(page);
      await expect(win).toHaveClass(/foglio/);
      await expect(win).not.toHaveClass(/modale--finestra/);
      const box = (await win.boundingBox())!;
      expect(Math.round(box.width)).not.toBe(560);
      await page.keyboard.press("Escape");
      await expect(win).toBeHidden();
    }
  });
});

test.describe("C8 e C9", () => {
  test("CA-38: il numero ha il margine, il colore e il peso giusti; nome «Persone 4»", async ({
    page,
  }) => {
    const group = tid(page, "ds-titolo-gruppo");
    const count = group.locator(".titolo-gruppo__conto");
    expect(await css(count, "margin-inline-start")).toBe(
      await resolve(count, "var(--space-2)", "width"),
    );
    expect(await css(count, "color")).toBe(
      await resolve(count, "var(--color-inchiostro-2)", "color"),
    );
    await expect(group.getByRole("heading", { level: 2 })).toHaveAccessibleName(
      "Persone 4",
    );
  });

  test("CA-39: senza il + è alto 44 a 390 px e meno a 1280; con un nome lungo il + resta dentro", async ({
    page,
  }) => {
    const simple = tid(page, "ds-titolo-gruppo-semplice");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(Math.round((await simple.boundingBox())!.height)).toBe(44);
    const long = tid(page, "ds-titolo-gruppo-lungo");
    const h = (await long.getByRole("heading").boundingBox())!;
    const p = (await long.getByRole("button").boundingBox())!;
    expect(p.x + p.width).toBeLessThanOrEqual(390);
    expect(p.x).toBeGreaterThanOrEqual(h.x + h.width - 1);
    expect(h.height).toBeGreaterThan(30);
    await page.setViewportSize({ width: 1280, height: 800 });
    expect((await simple.boundingBox())!.height).toBeLessThan(44);
  });

  test("CA-40: il riquadro ha bordo, raggio e spazio dai token", async ({
    page,
  }) => {
    const box = tid(page, "ds-riquadro-nest");
    expect(await css(box, "border-top-color")).toBe(
      await resolve(box, "var(--color-filo-2)", "color"),
    );
    expect(await css(box, "border-top-width")).toBe(
      await resolve(box, "var(--border-sottile)", "width"),
    );
    expect(await css(box, "border-top-left-radius")).toBe(
      await resolve(box, "var(--radius-l)", "width"),
    );
    expect(await css(box, "padding-top")).toBe(
      await resolve(box, "var(--space-5)", "width"),
    );
    expect(await css(box.locator(".riquadro-nest__testo"), "color")).toBe(
      await resolve(box, "var(--color-inchiostro-2)", "color"),
    );
  });

  test("CA-35 e CA-37: tipi della riga con il pallino", () => {
    const row: ListRowProps = {
      avatar: { name: "Sofia", color: "salvia" },
      title: "Sofia",
    };
    expect(row.avatar?.name).toBe("Sofia");
    const bad: ListRowProps = {
      // @ts-expect-error `avatar` and `icon` together are a type error
      avatar: { name: "Sofia", color: "salvia" },
      icon: "users",
      title: "Sofia",
    };
    expect(bad.title).toBe("Sofia");
  });
});

test.describe("rotte e regole comuni", () => {
  const ID = "9f1c2b3a-4d5e-4f60-8a7b-0c1d2e3f4a5b";

  test("CA-42: /membri/<id> sul computer ha il titolo e la freccia verso /nest", () => {
    expect(getDesktopBarConfig(`/membri/${ID}`)).toMatchObject({
      title: "Il tuo Nest",
      back: "/nest",
    });
    // On the phone the arrow, with no history, leads to /nest as before.
    expect(getBarConfig(`/membri/${ID}`)).toMatchObject({
      kind: "detail",
      fallback: "/nest",
    });
    // /nest itself has no arrow on a computer.
    expect(getDesktopBarConfig("/nest").back).toBeNull();
  });

  test("CA-43: nelle regole nuove nessun colore scritto a mano", () => {
    const css = readFileSync("src/app/components.css", "utf8");
    const start = css.indexOf("«IL TUO NEST» · PEZZI CONDIVISI");
    expect(start).toBeGreaterThan(0);
    // Skip the title comment of the section, then every other comment.
    const section = css
      .slice(start)
      .replace(/^[\s\S]*?\*\//, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    expect(section).not.toMatch(
      /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\b(white|black)\b(?!-)/,
    );
    const tokens = readFileSync("src/app/globals.css", "utf8");
    for (const name of [
      "--size-finestra",
      "--shadow-finestra",
      "--size-avatar-riga",
    ]) {
      expect(tokens).toContain(`${name}:`);
    }
  });

  test("CA-44: nessuna libreria per il codice QR in dependencies e devDependencies", () => {
    const now = JSON.parse(readFileSync("package.json", "utf8")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    // No library for the QR code (deferred to #677), whatever the runner has.
    const names = [
      ...Object.keys(now.dependencies),
      ...Object.keys(now.devDependencies),
    ];
    expect(names.filter((name) => /qr/i.test(name))).toEqual([]);
  });
});
