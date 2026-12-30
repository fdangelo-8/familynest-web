import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { createUserWithoutConsents } from "../fixtures/accesso-a20";
import { needKeys } from "../fixtures/accesso-principale";
import { signInContext } from "../fixtures/accesso-password";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { T_I1, activeLink, publicPath, seedList } from "../fixtures/desideri";
import { withFigli } from "../fixtures/figlio";
import { recordResponseBodies } from "../fixtures/response-bodies";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Informativa sulla privacy e Termini, «versione di prova» (#147, PR #1235).
// «CA-n» = criteri del commento 8203270488 della issue. I testi approvati sono
// copiati in tests/fixtures/legal/*.txt (Testo A e Testo B, senza i titoli):
// non si leggono dai messaggi dell'app, altrimenti il confronto sarebbe con se
// stesso. CA-22 non è qui: aspetta la richiesta database #1232.

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 800 };

const PRIVACY = {
  path: "/privacy",
  h1: "Informativa sulla privacy",
  file: "privacy.txt",
} as const;
const TERMS = {
  path: "/termini",
  h1: "Termini d'uso",
  file: "termini.txt",
} as const;
const PAGES = [PRIVACY, TERMS] as const;

const GARANTE = "https://www.garanteprivacy.it";
const GOOGLE_POLICY =
  "https://developers.google.com/terms/api-services-user-data-policy";
const APPLE = "https://account.apple.com";

const GIFT_H2 = "Se regali qualcosa da una lista desideri";
const HOLDER_H2 = "Chi è il titolare";

/** The non empty lines of the approved text. */
const approved = (file: string): string[] =>
  readFileSync(join(process.cwd(), "tests/fixtures/legal", file), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "");

const approvedTitles = (file: string): string[] =>
  approved(file)
    .filter((line) => line.startsWith("#### "))
    .map((line) => line.slice(5));

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const h2s = (page: Page) => page.locator("main h2");
const h3s = (page: Page) => page.locator("main h3");

/** A section of the text, found by its `h2`. */
const section = (page: Page, title: string): Locator =>
  page.locator("main section").filter({
    has: page.getByRole("heading", { level: 2, name: title, exact: true }),
  });

const notice = (page: Page): Locator => page.getByRole("note");

/**
 * Writes what the page shows under the heading in the same form as the approved
 * text: one line per block, `####` for `h2`, a bold line for `h3`, `- ` for the
 * points of a list, `**bold**` and backticks for `strong` and `code`. Any other
 * element, or a list that is not an `ul`, ends up as `?<tag>` and fails.
 */
async function documentAsText(page: Page): Promise<string[]> {
  return page.locator("main").evaluate((main) => {
    const inline = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
      const el = node as Element;
      if (el.tagName === "UL") return "";
      const inner = [...el.childNodes].map(inline).join("");
      if (el.tagName === "STRONG") return `**${inner}**`;
      if (el.tagName === "CODE") return `\`${inner}\``;
      return inner;
    };
    const lines: string[] = [];
    const list = (ul: Element, indent: string) => {
      for (const li of ul.children) {
        if (li.tagName !== "LI") {
          lines.push(`?${li.tagName}`);
          continue;
        }
        lines.push(`${indent}- ${inline(li).trim()}`);
        for (const nested of li.querySelectorAll(":scope > ul")) {
          list(nested, `${indent}  `);
        }
      }
    };
    const block = (el: Element) => {
      if (el.getAttribute("role") === "note") {
        lines.push(`> ${inline(el).trim()}`);
      } else if (el.tagName === "SECTION") {
        for (const child of el.children) block(child);
      } else if (el.tagName === "H2") {
        lines.push(`#### ${inline(el).trim()}`);
      } else if (el.tagName === "H3") {
        lines.push(`**${inline(el).trim()}**`);
      } else if (el.tagName === "P") {
        lines.push(inline(el).trim());
      } else if (el.tagName === "UL") {
        list(el, "");
      } else {
        lines.push(`?${el.tagName}`);
      }
    };
    for (const child of main.lastElementChild!.children) block(child);
    return lines;
  });
}

/** True once the `h2` has been scrolled near the top of the window. */
async function expectAtTop(page: Page, id: string) {
  const heading = page.locator(`h2#${id}`);
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => (await heading.boundingBox())?.y ?? Infinity)
    .toBeLessThan(80);
}

async function visitor(browser: Browser, baseURL: string | undefined) {
  return browser.newContext({
    baseURL,
    viewport: test.info().project.use.viewport,
  });
}

// ------------------------------------------------------------ pagina e testo

test.describe("pagina e testo", () => {
  for (const { path, h1: title, file } of PAGES) {
    test(`CA-1: ${path} senza sessione risponde 200 senza rimandi, con titolo e un solo h1`, async ({
      page,
    }) => {
      const response = await page.request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(200);
      await page.goto(path);
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(page).toHaveTitle(`FamilyNest · ${title}`);
      await expect(h1(page)).toHaveCount(1);
      await expect(h1(page)).toHaveText(title);
      await expect(
        page.getByRole("link", { name: "Torna all'accesso", exact: true }),
      ).toBeVisible();
      await expect(
        page.locator("main").getByText("FamilyNest", { exact: true }),
      ).toBeVisible();
    });

    test(`CA-5: ${path} mostra il testo approvato parola per parola, con gli elenchi come ul/li`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      expect(await documentAsText(page)).toEqual(approved(file));
      await expect(page.locator("main ol")).toHaveCount(0);
    });

    test(`CA-6: ${path} ha la data del 29 dicembre 2026 come prima riga sotto l'h1`, async ({
      page,
    }) => {
      await page.goto(path);
      expect((await documentAsText(page))[0]).toBe(
        "Ultimo aggiornamento: 29 dicembre 2026",
      );
    });

    test(`CA-7: ${path} ha l'avviso «Versione di prova» prima del testo, visibile a 390 × 844 senza scorrere`, async ({
      page,
    }) => {
      for (const size of [PHONE, COMPUTER]) {
        await page.setViewportSize(size);
        await page.goto(path);
        await expect(notice(page)).toHaveCount(1);
        await expect(notice(page).locator("strong")).toHaveText(
          "Versione di prova.",
        );
        await expect(notice(page)).toBeInViewport({ ratio: 1 });
      }
      const lines = await documentAsText(page);
      const expected = approved(file);
      expect(lines.slice(1, 3)).toEqual(expected.slice(1, 3));
      expect(lines[1]).toMatch(/^> \*\*Versione di prova\.\*\*/);
    });

    test(`CA-8: ${path} non ha segnaposto, parentesi quadre fuori dal codice né «in arrivo»`, async ({
      page,
    }) => {
      const html = await (await page.request.get(path)).text();
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      const visible = await page.locator("body").innerText();
      const markup = await page.locator("main").evaluate((main) => {
        const copy = main.cloneNode(true) as Element;
        for (const code of copy.querySelectorAll("code")) code.remove();
        return copy.outerHTML;
      });
      for (const bad of ["[", "]"]) {
        expect(visible).not.toContain(bad);
        expect(markup).not.toContain(bad);
      }
      for (const bad of ["DA COMPLETARE", "In arrivo", "Stiamo preparando"]) {
        expect(visible).not.toContain(bad);
        expect(html).not.toContain(bad);
      }
    });

    test(`CA-9: ${path} non ha link mailto: o tel: né una @ nel testo`, async ({
      page,
    }) => {
      const html = await (await page.request.get(path)).text();
      expect(html).not.toMatch(/href=\\?["'](mailto|tel):/i);
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      await expect(
        page.locator('a[href^="mailto:" i], a[href^="tel:" i]'),
      ).toHaveCount(0);
      expect(await page.locator("body").innerText()).not.toContain("@");
    });
  }

  test("CA-2: /privacy ha i 15 h2 del testo approvato, in ordine", async ({
    page,
  }) => {
    const titles = approvedTitles(PRIVACY.file);
    expect(titles).toHaveLength(15);
    expect(titles[0]).toBe(HOLDER_H2);
    expect(titles[14]).toBe("Contatti");
    await page.goto(PRIVACY.path);
    await expect(h2s(page)).toHaveText(titles);
  });

  test("CA-3: /privacy ha gli 8 h3, nelle loro due sezioni", async ({
    page,
  }) => {
    const data = [
      "Il tuo account",
      "Il tuo Nest",
      "Quello che scrivi nell'app",
      "Dati tecnici",
      "Cosa non chiediamo",
    ];
    const cookies = [
      "Cookie",
      "Memoria del browser",
      "Sul tuo telefono, nell'app installata",
    ];
    await page.goto(PRIVACY.path);
    await expect(h3s(page)).toHaveText([...data, ...cookies]);
    await expect(
      section(page, "Quali dati trattiamo").locator("h3"),
    ).toHaveText(data);
    await expect(
      section(page, "Cookie e memoria del dispositivo").locator("h3"),
    ).toHaveText(cookies);
  });

  test("CA-4: /termini ha i 16 h2 del testo approvato e nessun h3", async ({
    page,
  }) => {
    const titles = approvedTitles(TERMS.file);
    expect(titles).toHaveLength(16);
    await page.goto(TERMS.path);
    await expect(h2s(page)).toHaveText(titles);
    await expect(h3s(page)).toHaveCount(0);
  });

  test("CA-14: la sezione dei calendari collegati dice che si legge soltanto e come trattiamo Google e iCloud", async ({
    page,
  }) => {
    await page.goto(PRIVACY.path);
    const calendars = section(
      page,
      "Calendari collegati: Google, Outlook e iCloud",
    );
    for (const phrase of [
      "rispettano le Norme sui dati utente dei servizi API di Google, compresi i requisiti di Uso limitato",
      "FamilyNest legge e basta: non scrive, non cambia e non cancella niente nei tuoi calendari",
    ]) {
      await expect(calendars).toContainText(phrase);
    }
    await expect(
      calendars.locator("li").filter({ hasText: "iCloud:" }),
    ).toContainText("Le conserviamo cifrate");
    await expect(
      calendars.locator("li").filter({ hasText: "Scollega:" }),
    ).toContainText("ti consigliamo di farlo su account.apple.com");
  });

  test("CA-15: la base giuridica dichiara niente pubblicità, vendita, cessione o profilazione", async ({
    page,
  }) => {
    await page.goto(PRIVACY.path);
    await expect(
      section(page, "Perché li usiamo e su quale base"),
    ).toContainText(
      "Non usiamo i tuoi dati per la pubblicità, non li vendiamo, non li diamo ad altri per i loro scopi e non facciamo profilazione",
    );
  });
});

// -------------------------------------------------------------- ancore e link

test.describe("ancore e link", () => {
  test("CA-10: /privacy#chi-regala scorre alla sezione e il link «Chi è il titolare» porta al suo h2", async ({
    page,
  }) => {
    await page.goto("/privacy#chi-regala");
    await expect(page.locator("#chi-regala")).toHaveCount(1);
    await expect(page.locator("h2#chi-regala")).toHaveText(GIFT_H2);
    await expect(page.locator("h2#chi-titolare")).toHaveText(HOLDER_H2);
    await expectAtTop(page, "chi-regala");

    const link = section(page, GIFT_H2).getByRole("link", {
      name: HOLDER_H2,
      exact: true,
    });
    await expect(link).toHaveAttribute("href", "#chi-titolare");
    await link.click();
    await expect(page).toHaveURL(/\/privacy#chi-titolare$/);
    await expectAtTop(page, "chi-titolare");
  });

  test("CA-11: dal foglio «Lo regalo io» di /desideri/<codice> si arriva a /privacy#chi-regala", async ({
    page,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    await withFigli(async (figli) => {
      const wish = await seedList(figli);
      const { code } = await activeLink(wish);
      await page.goto(publicPath(code));
      await page
        .locator("li.riga-regalo:visible, li.scheda-regalo:visible")
        .filter({ hasText: T_I1 })
        .getByRole("button", { name: "Lo regalo io", exact: true })
        .click();
      const dialog = page.getByRole("dialog", { name: T_I1, exact: true });
      const link = dialog.getByRole("link", {
        name: /^Informativa sulla privacy/,
      });
      await expect(link).toHaveAttribute("href", "/privacy#chi-regala");
      const [tab] = await Promise.all([
        page.context().waitForEvent("page"),
        link.click(),
      ]);
      await expect(tab).toHaveURL(/\/privacy#chi-regala$/);
      await expect(h1(tab)).toHaveText(PRIVACY.h1);
      await expectAtTop(tab, "chi-regala");
      // The code of the list never reaches the notice.
      expect(tab.url()).not.toContain(code);
      expect(await tab.evaluate(() => document.referrer)).toBe("");
    });
  });

  test("CA-12: da /privacy «Termini d'uso» porta a /termini", async ({
    page,
  }) => {
    await page.goto(PRIVACY.path);
    const links = page
      .locator("main")
      .getByRole("link", { name: TERMS.h1, exact: true });
    await expect(links).toHaveCount(1);
    await links.click();
    await expect(page).toHaveURL(/\/termini$/);
    await expect(h1(page)).toHaveText(TERMS.h1);
  });

  test("CA-12: da /termini ogni «Informativa sulla privacy» (introduzione e sospensione) porta a /privacy", async ({
    page,
  }) => {
    await page.goto(TERMS.path);
    const links = page
      .locator("main")
      .getByRole("link", { name: PRIVACY.h1, exact: true });
    // Two in the introduction, one in «Sospensione e chiusura dell'account».
    await expect(links).toHaveCount(3);
    await expect(
      section(page, "Sospensione e chiusura dell'account").getByRole("link", {
        name: PRIVACY.h1,
        exact: true,
      }),
    ).toHaveCount(1);
    for (let index = 0; index < 3; index++) {
      await page.goto(TERMS.path);
      await links.nth(index).click();
      await expect(page).toHaveURL(/\/privacy$/);
      await expect(h1(page)).toHaveText(PRIVACY.h1);
    }
  });

  test("CA-13: i link esterni hanno gli indirizzi approvati e nessun link apre una nuova scheda", async ({
    page,
  }) => {
    const expected = {
      [PRIVACY.path]: [
        [GARANTE_NAME, GARANTE],
        ["account.apple.com", APPLE],
        ["Norme sui dati utente dei servizi API di Google", GOOGLE_POLICY],
        [GARANTE_NAME, GARANTE],
        ["account.apple.com", APPLE],
      ],
      [TERMS.path]: [["account.apple.com", APPLE]],
    };
    for (const [path, links] of Object.entries(expected)) {
      await page.goto(path);
      await expect(h1(page)).toHaveCount(1);
      const external = await page
        .locator('main a[href^="http"]')
        .evaluateAll((anchors) =>
          anchors.map((a) => [a.textContent, a.getAttribute("href")]),
        );
      expect(external, path).toEqual(links);
      await expect(page.locator("main a[target]")).toHaveCount(0);
    }
  });

  for (const { path } of PAGES) {
    test(`CA-16: da ${path} «Torna all'accesso» porta a /accesso`, async ({
      page,
    }) => {
      await page.goto(path);
      await page
        .getByRole("link", { name: "Torna all'accesso", exact: true })
        .click();
      await expect(page).toHaveURL(/\/accesso$/);
      await expect(h1(page)).toHaveCount(1);
    });
  }

  for (const from of ["/accesso", "/accesso/mail"]) {
    test(`CA-17: da ${from} i link della riga legale portano a informativa e termini`, async ({
      page,
    }) => {
      for (const { path, h1: title } of PAGES) {
        await page.goto(from);
        // The server page shows the link where it will not stay: when the
        // scripts take over, the first visit on the phone starts the entrance
        // and the sheet leaves the screen. A click across that moment is lost
        // (#1238), so wait for the scripts and then for the entrance.
        await expect(
          page.locator("#accesso-mail-modulo:not([data-attesa])"),
        ).toBeVisible();
        await waitForAnimationsToEnd(page);
        await page
          .getByRole("link", { name: title, exact: true })
          .filter({ visible: true })
          .click();
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await expect(h1(page)).toHaveText(title);
      }
    });
  }

  const CONSENT_LINKS = [
    ["Informativa", PRIVACY],
    ["Termini", TERMS],
  ] as const;

  /** The consent links open in a new tab. */
  async function expectConsentLinks(page: Page) {
    for (const [name, target] of CONSENT_LINKS) {
      const [tab] = await Promise.all([
        page.context().waitForEvent("page"),
        page.getByRole("link", { name, exact: true }).click(),
      ]);
      await expect(tab).toHaveURL(new RegExp(`${target.path}$`));
      await expect(h1(tab)).toHaveText(target.h1);
      await tab.close();
    }
  }

  test("CA-17: da /accesso/crea-account «Informativa» e «Termini» portano alle due pagine", async ({
    page,
  }) => {
    await page.goto("/accesso/crea-account");
    await expectConsentLinks(page);
  });

  test("CA-17: da /accesso/consensi «Informativa» e «Termini» portano alle due pagine", async ({
    page,
    baseURL,
  }) => {
    needKeys();
    const user = await createUserWithoutConsents();
    try {
      await signInContext(page.context(), baseURL as string, user);
      await page.goto("/accesso/consensi");
      await expectConsentLinks(page);
    } finally {
      await user.remove();
    }
  });
});

const GARANTE_NAME = "Garante per la protezione dei dati personali";

// ------------------------------------------------- forme, senza script, axe

test.describe("forma e disponibilità", () => {
  for (const { path, h1: title, file } of PAGES) {
    // «Il testo» is what goes under the heading (with the back link). The line
    // «FamilyNest» above the h1 is the shared heading kept as before («restano
    // come oggi»), in the 13 px of `--text-nota-size`.
    test(`CA-18: ${path} a 390 px non scorre di lato, testo sotto il titolo e code di almeno 15 px`, async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(PHONE.width);
      const small = await page.locator("main").evaluate((main) =>
        [...main.querySelectorAll("*")]
          .filter((el) => !el.matches(".intestazione__sopra"))
          .filter((el) =>
            [...el.childNodes].some(
              (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
            ),
          )
          .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 15)
          .map((el) => `${el.tagName} ${el.textContent?.slice(0, 40)}`),
      );
      expect(small).toEqual([]);
    });

    test(`CA-18: ${path} a 1280 px ha la colonna di 720 px, centrata, senza scorrimento orizzontale`, async ({
      page,
    }) => {
      await page.setViewportSize(COMPUTER);
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      const box = await page.locator("main").evaluate((main) => {
        const rect = main.lastElementChild!.getBoundingClientRect();
        const { clientWidth, scrollWidth } = document.documentElement;
        return {
          width: rect.width,
          left: rect.left,
          right: clientWidth - rect.right,
          overflow: scrollWidth - clientWidth,
        };
      });
      // --grid-colonna-stretta, the column the pages had before.
      expect(box.width).toBeCloseTo(720, 0);
      expect(Math.abs(box.left - box.right)).toBeLessThanOrEqual(1);
      expect(box.overflow).toBeLessThanOrEqual(0);
    });

    for (const colorScheme of ["light", "dark"] as const) {
      test(`CA-19: ${path}, tema ${colorScheme === "light" ? "chiaro" : "scuro"}, senza violazioni axe serious o critical a 390 e 1280 px`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme });
        for (const size of [PHONE, COMPUTER]) {
          await page.setViewportSize(size);
          await page.goto(path);
          await expect(h1(page)).toHaveText(title);
          await waitForAnimationsToEnd(page);
          const results = await new AxeBuilder({ page }).analyze();
          expect(
            results.violations.filter((v) =>
              ["serious", "critical"].includes(v.impact ?? ""),
            ),
            `${size.width}px`,
          ).toEqual([]);
        }
      });
    }

    test(`CA-20: ${path} senza JavaScript ha h1, h2, avviso e testo, e non è noindex`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({
        baseURL,
        javaScriptEnabled: false,
        viewport: test.info().project.use.viewport,
      });
      try {
        const page = await context.newPage();
        const response = await page.goto(path);
        expect(response?.headers()["x-robots-tag"] ?? "").not.toContain(
          "noindex",
        );
        for (const meta of await page.locator('meta[name="robots"]').all()) {
          expect(await meta.getAttribute("content")).not.toContain("noindex");
        }
        await expect(h1(page)).toHaveText(title);
        await expect(h1(page)).toBeVisible();
        await expect(h2s(page)).toHaveText(approvedTitles(file));
        await expect(notice(page)).toBeVisible();
        expect(await documentAsText(page)).toEqual(approved(file));
      } finally {
        await context.close();
      }
    });
  }
});

// ---------------------------------------------------------------- isolamento

// From supabase/seed.sql: Casa D'Angelo (A) and Casa Bianchi (B).
const SEED_NAMES =
  /\b(Marco|Laura|Sofia|Tommaso|Biscotto|Giulia|Paolo|Leo|Anna|Bianchi)\b|D(&#x27;|&#39;|'|\\u0027)Angelo/;

test.describe("isolamento", () => {
  test("CA-21: anonimo, A e B vedono la stessa pagina, senza nomi né mail né Nest di A e di B", async ({
    browser,
    baseURL,
  }) => {
    test.skip(!usersConfigured("A", "B"), skipReason("A", "B"));
    const emails = [
      process.env.TEST_USER_A_EMAIL as string,
      process.env.TEST_USER_B_EMAIL as string,
    ];
    for (const { path, h1: title, file } of PAGES) {
      const seen: string[] = [];
      for (const who of ["anonimo", "A", "B"] as const) {
        const context = await visitor(browser, baseURL);
        try {
          if (who !== "anonimo") {
            await signInAs(context, baseURL as string, who);
            expect((await context.cookies()).length).toBeGreaterThan(0);
          }
          const page = await context.newPage();
          const { bodies, errors } = await recordResponseBodies(page);
          await page.goto(path);
          await page.waitForLoadState("networkidle");
          expect(new URL(page.url()).pathname, who).toBe(path);
          await expect(h1(page)).toHaveText(title);
          await expect(h2s(page)).toHaveText(approvedTitles(file));
          seen.push(await page.locator("main").innerHTML());

          expect(errors).toEqual([]);
          expect(bodies.length).toBeGreaterThan(0);
          const received = [
            await page.content(),
            ...bodies.map((response) => response.body),
          ];
          for (const body of received) {
            expect(body.match(SEED_NAMES)?.[0], who).toBeUndefined();
            for (const email of emails) expect(body).not.toContain(email);
          }
        } finally {
          await context.close();
        }
      }
      expect(seen[1], `${path}: A`).toBe(seen[0]);
      expect(seen[2], `${path}: B`).toBe(seen[0]);
    }
  });
});
