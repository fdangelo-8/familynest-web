import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { hasAppRoute } from "../../src/lib/app-routes";
import {
  allInvitations,
  countActions,
  cutActions,
  openAs,
  pendingInvitation,
  recordAnswers,
  SENT_TODAY,
  SENT_YESTERDAY,
  withAlone,
  withCouple,
  withNestA,
} from "../fixtures/nest-a13";
import {
  checkMessagesFile,
  describeFindings,
  scanSource,
} from "../fixtures/i18n-scan";
import { holdNavigation } from "../fixtures/held-navigation";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// «Il tuo Nest» (A13, #546): the page, the invitation, the isolation between
// Nests. One test per criterion, the code of the criterion in the name. The
// data of every test is built for it with throwaway users (see
// tests/fixtures/nest-a13.ts) and deleted at the end. The adult's page is in
// membro-nest.spec.ts, the animal's page in membro-modifica.spec.ts.

test.skip(!throwawayConfigured(), throwawaySkipReason);

const HOUSEHOLD_FULL_MESSAGE =
  "Il Nest è al completo: ci stanno al massimo 10 tra persone e animali.";

const isPhone = (name: string) => name === "mobile";
const isComputer = (name: string) => name === "desktop";

/** The block of a group, found by the title of its h2. */
const group = (page: Page, title: string | RegExp) =>
  page.locator("section").filter({
    has: page.getByRole("heading", { level: 2, name: title }),
  });

const plus = (page: Page, title: RegExp, name: string) =>
  group(page, title).getByRole("button", { name, exact: true });

const inviteDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Chi vuoi invitare?" });

const addDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Aggiungi un figlio o un animale" });

/** Vertical order of the elements on a phone: each one lower than the one before. */
async function expectTopToBottom(items: Locator[]) {
  let previous = -1;
  for (const item of items) {
    await expect(item).toBeVisible();
    const box = await item.boundingBox();
    expect(box, "l'elemento ha un riquadro").not.toBeNull();
    expect(box!.y).toBeGreaterThan(previous);
    previous = box!.y;
  }
}

// ------------------------------------------------------------------ i18n

test.describe("testi", () => {
  test("CA-i18n: nessun testo dell'area sta nei componenti, tutti sono in messages/it.ts", () => {
    const root = process.cwd();
    const folders = [
      "src/components/nest",
      "src/components/membri",
      "src/app/(app)/nest",
      "src/app/(app)/membri",
    ];
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(join(root, dir), {
        withFileTypes: true,
      })) {
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (/\.tsx?$/.test(entry.name)) files.push(path);
      }
    };
    folders.forEach(walk);
    expect(files.length).toBeGreaterThan(10);

    const found = files.flatMap((file) =>
      file.endsWith("/messages/it.ts")
        ? checkMessagesFile(readFileSync(join(root, file), "utf8"), file).map(
            (finding) => ({ ...finding, file }),
          )
        : scanSource(readFileSync(join(root, file), "utf8"), { path: file }),
    );
    expect(describeFindings(found)).toEqual([]);

    // The texts of the criteria are really in the message files.
    const nestMessages = readFileSync(
      join(root, "src/components/nest/messages/it.ts"),
      "utf8",
    );
    for (const text of [
      "Persone",
      "In attesa",
      "Animali",
      "Invita una persona",
      "Aggiungi un figlio o un animale",
      "Chi vuoi invitare?",
      "Per ora ci sei solo tu",
    ]) {
      expect(nestMessages).toContain(text);
    }
  });
});

// ---------------------------------------------------------------- pagina

test.describe("pagina", () => {
  test("CA-1: gruppi Persone, In attesa e Animali, nell'ordine, con i due + a 390 px", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido solo a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await expect(
        page.getByRole("heading", { level: 1, name: "Il tuo Nest" }),
      ).toBeVisible();
      await expect(page.getByText("Casa Bianchi")).toHaveCount(0);

      const people = page.getByRole("heading", { level: 2, name: "Persone 4" });
      const waiting = page.getByRole("heading", {
        level: 2,
        name: "In attesa 1",
      });
      const animals = page.getByRole("heading", {
        level: 2,
        name: "Animali 2",
      });
      await expectTopToBottom([
        people,
        page.getByRole("link", { name: /Marco\s*Tu$/ }),
        page.getByRole("link", { name: /Laura$/ }),
        page.getByRole("link", { name: /Sofia\s*9 anni$/ }),
        page.getByRole("link", { name: /Tommaso\s*6 anni$/ }),
        waiting,
        group(page, "In attesa 1").getByText("Giorgia", { exact: true }),
        animals,
        page.getByRole("link", { name: /Biscotto\s*Cane · 4 anni$/ }),
        page.getByRole("link", { name: /Miele\s*Gatto$/ }),
      ]);
      await expect(plus(page, /^Persone/, "Invita una persona")).toBeVisible();
      await expect(
        plus(page, /^Animali/, "Aggiungi un figlio o un animale"),
      ).toBeVisible();
    });
  });

  test("CA-2: righe sotto i nomi, senza le parole del disegno vecchio", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido solo a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await expect(
        page.getByRole("link", { name: /Marco\s*Tu$/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Sofia\s*9 anni$/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Tommaso\s*6 anni$/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Biscotto\s*Cane · 4 anni$/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Miele\s*Gatto$/ }),
      ).toBeVisible();
      // Laura: the name and nothing else under it.
      const laura = page.getByRole("link", { name: /Laura$/ });
      await expect(laura).toBeVisible();
      expect(await laura.innerText()).toMatch(/^\s*(L\s*)?Laura\s*$/);
      await expect(
        page.getByText(/Figlia|Figlio|Adulta|amministratore/),
      ).toHaveCount(0);
    });
  });

  test("CA-3: i pallini mostrano «Mi» per Miele e «M» per Marco", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const main = page.getByRole("main");
      const miele = main.getByRole("link", { name: /Miele/ });
      const marco = main.getByRole("link", { name: /Marco/ });
      await expect(miele.locator(".avatar")).toHaveText("Mi");
      await expect(marco.locator(".avatar")).toHaveText("M");
    });
  });

  test("CA-4: le righe portano a /membri/<id>, /figli/<id> e /profilo", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido solo a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("link", { name: /Laura$/ }).click();
      await expect(page).toHaveURL(new RegExp(`/membri/${nest.ids["Laura"]}$`));

      await page.goto("/nest");
      await page.getByRole("link", { name: /Sofia\s*9 anni$/ }).click();
      await expect(page).toHaveURL(new RegExp(`/figli/${nest.ids["Sofia"]}$`));

      await page.goto("/nest");
      await page.getByRole("link", { name: /Marco\s*Tu$/ }).click();
      await expect(page).toHaveURL(/\/profilo$/);
    });
  });

  test("CA-5: Giorgia in attesa, con le azioni, la frase e la riga che non è un link", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const waiting = group(page, "In attesa 1");
      await expect(waiting.getByText("Giorgia", { exact: true })).toBeVisible();
      await expect(
        waiting.getByText(SENT_YESTERDAY, { exact: true }),
      ).toBeVisible();
      await expect(
        waiting.getByRole("button", {
          name: "Manda di nuovo l'invito a Giorgia",
        }),
      ).toBeVisible();
      await expect(
        waiting.getByRole("button", { name: "Annulla l'invito a Giorgia" }),
      ).toBeVisible();
      await expect(
        waiting.getByText(
          "Finché Giorgia non entra non vede niente. Il suo colore, il rosa, è già tenuto da parte.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(waiting.getByRole("link")).toHaveCount(0);
    });
  });

  test("CA-5 (computer): «Manda di nuovo» e «Annulla l'invito» sulla stessa riga e la frase su una riga", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Criterio valido a 1280 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const waiting = group(page, "In attesa 1");
      const againButton = waiting.getByRole("button", {
        name: "Manda di nuovo l'invito a Giorgia",
      });
      const cancelButton = waiting.getByRole("button", {
        name: "Annulla l'invito a Giorgia",
      });
      const sentence = waiting.locator(".nest__nota");
      await expect(againButton).toBeVisible();
      await expect(cancelButton).toBeVisible();
      await expect(sentence).toBeVisible();
      const again = await againButton.boundingBox();
      const cancel = await cancelButton.boundingBox();
      expect(Math.abs(again!.y - cancel!.y)).toBeLessThan(8);
      const box = await sentence.boundingBox();
      const lineHeight = await sentence.evaluate((el) =>
        parseFloat(getComputedStyle(el).lineHeight),
      );
      expect(box!.height).toBeLessThan(lineHeight * 1.5);
    });
  });

  test("CA-5 (caricamento): il titolo «Persone» non salta e le righe a scheletro sono da 72 px", async () => {
    const loading = readFileSync(
      join(process.cwd(), "src/app/(app)/nest/loading.tsx"),
      "utf8",
    );
    // Same wrapper as the loaded page (the 32 px above the group title).
    expect(loading).toMatch(
      /<section className="nest__gruppo">[\s\S]*Skeleton/,
    );
    // The line of the computer bar shows its skeleton while the data arrives (#932).
    expect(loading).toContain("<BarSubtitle loading />");
    const css = readFileSync(
      join(process.cwd(), "src/app/components.css"),
      "utf8",
    );
    expect(css).toMatch(/\.nest__scheletro \{[^}]*gap: var\(--space-0\)/);
  });

  for (const { width, height, shown } of [
    { width: 1280, height: 800, shown: true },
    { width: 390, height: 844, shown: false },
  ]) {
    test(`#932 (caricamento): a ${width} px la riga a scheletro della barra ${shown ? "c'è e poi lascia il posto al testo" : "non compare"}`, async ({
      page,
      baseURL,
    }) => {
      await withNestA(async (nest) => {
        await page.setViewportSize({ width, height });
        await nest.marco.signInContext(page.context(), baseURL as string);
        const { release, clickWhenReady } = await holdNavigation(
          page,
          /\/nest\?_rsc=/,
        );
        await page.goto("/spazi");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        // A15 (#548): with «Liste dei desideri» in Spazi, «Il tuo Nest» is in
        // the page only below 760 px; on a computer it is in the sidebar.
        await clickWhenReady(
          shown
            ? page
                .getByTestId("barra-laterale")
                .getByRole("link", { name: /Il tuo Nest/ })
            : page
                .getByRole("main")
                .getByRole("link", { name: /^Il tuo Nest/ }),
        );
        // The shell of this page: /spazi and the group of routes have a
        // «Caricamento in corso» of their own (#1239).
        await expect(
          page.locator("main.pagina--nest").getByText("Caricamento in corso"),
        ).toBeAttached();
        const skeleton = page.getByTestId("barra-alto-sotto-scheletro");
        if (shown) {
          await expect(skeleton).toBeVisible();
        } else {
          await expect(skeleton).toBeHidden();
        }
        release();
        await expect(
          page.getByRole("heading", { level: 2, name: "Persone 4" }),
        ).toBeVisible();
        await expect(skeleton).toHaveCount(0);
        if (shown) {
          await expect(page.locator("#barra-alto-sotto")).toBeVisible();
        }
      });
    });
  }

  test("CA-5 (invito non ancora mandato):«Invito non ancora mandato» con «Manda l'invito»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(
      async (nest) => {
        await openAs(page, nest.marco, baseURL);
        const waiting = group(page, "In attesa 1");
        await expect(
          waiting.getByText("Invito non ancora mandato", { exact: true }),
        ).toBeVisible();
        await expect(
          waiting.getByRole("button", { name: "Manda l'invito a Giorgia" }),
        ).toBeVisible();
      },
      { giorgia: "unsent" },
    );
  });

  test("CA-6: invito scaduto ieri, «Invito scaduto» con «Manda di nuovo» e «Annulla l'invito»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(
      async (nest) => {
        await openAs(page, nest.marco, baseURL);
        const waiting = group(page, "In attesa 1");
        await expect(
          waiting.getByText("Invito scaduto", { exact: true }),
        ).toBeVisible();
        await expect(
          waiting.getByRole("button", {
            name: "Manda di nuovo l'invito a Giorgia",
          }),
        ).toBeVisible();
        await expect(
          waiting.getByRole("button", { name: "Annulla l'invito a Giorgia" }),
        ).toBeVisible();
      },
      { giorgia: "expired" },
    );
  });

  test("CA-7: Laura vede Giorgia «Invito in attesa», senza azioni, senza «Invita una persona» e senza il token", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      const [invitation] = await pendingInvitation(
        nest.marco,
        nest.ids["Giorgia"]!,
      );
      const answers = recordAnswers(page);
      await openAs(page, nest.laura!, baseURL);
      const waiting = group(page, "In attesa 1");
      await expect(
        waiting.getByText("Invito in attesa", { exact: true }),
      ).toBeVisible();
      await expect(waiting.getByText("Giorgia", { exact: true })).toBeVisible();
      await expect(waiting.getByRole("button")).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Invita una persona" }),
      ).toHaveCount(0);
      await expect(page.getByLabel("Invita una persona")).toHaveCount(0);
      await expect(page.getByText(SENT_YESTERDAY)).toHaveCount(0);

      const bodies = await answers.text();
      expect(bodies).toContain("Giorgia");
      expect(bodies).not.toContain(invitation!.token);
    });
  });

  test("CA-8: Elena da sola, a 390 px solo il riquadro e i due pulsanti", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withAlone(async (elena) => {
      await openAs(page, elena, baseURL);
      const people = group(page, "Persone 1");
      await expect(people).toBeVisible();
      await expect(people.getByRole("link")).toHaveCount(1);
      await expect(people.getByRole("button")).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Per ora ci sei solo tu" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Invita una persona", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", {
          name: "Aggiungi un figlio o un animale",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 2, name: /^Animali/ }),
      ).toHaveCount(0);
      await expect(page.getByText("Propositi di casa")).toHaveCount(0);
      await expect(page.getByText("Impostazioni del Nest")).toHaveCount(0);
      // The words «per ora ci sei solo tu» are only in the box.
      await expect(page.getByText(/per ora ci sei solo tu/i)).toHaveCount(1);
    });
  });

  test("CA-8 (computer): la barra in alto dice «<nome del Nest> · per ora ci sei solo tu»", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Criterio valido a 1280 px");
    await withAlone(async (elena) => {
      await openAs(page, elena, baseURL);
      await expect(
        page
          .getByTestId("barra-alto")
          .getByText("Casa Rossi · per ora ci sei solo tu", { exact: true }),
      ).toBeVisible();
    });
  });

  test("CA-9: Nest in coppia, a 390 px la frase alla pari, «Se la famiglia cresce» e nessun + in Persone", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withCouple(async (nest) => {
      await openAs(page, nest.anna, baseURL);
      const people = group(page, "Persone 2");
      await expect(people).toBeVisible();
      await expect(people.getByRole("button")).toHaveCount(0);
      await expect(
        page.getByText(
          "In due siete alla pari: ognuno può cambiare le impostazioni.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /^Impostazioni del Nest/ }),
      ).toBeVisible();
      const grow = group(page, "Se la famiglia cresce");
      await expect(grow).toBeVisible();
      await expect(
        grow.getByRole("button", { name: "Aggiungi un figlio o un animale" }),
      ).toBeVisible();
      await expect(
        grow.getByRole("button", { name: "Invita una persona" }),
      ).toBeVisible();
      await expect(page.getByText(/Anna e Luca · in due/)).toHaveCount(0);
    });
  });

  test("CA-9 (computer): la barra in alto dice «Anna e Luca · in due»", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Criterio valido a 1280 px");
    await withCouple(async (nest) => {
      await openAs(page, nest.anna, baseURL);
      await expect(
        page
          .getByTestId("barra-alto")
          .getByText("Anna e Luca · in due", { exact: true }),
      ).toBeVisible();
    });
  });

  test("CA-10: in fondo solo «Impostazioni del Nest», dopo Animali, e nessun pulsante a tutta larghezza", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const settings = page.getByRole("link", {
        name: /^Impostazioni del Nest/,
      });
      await expect(settings).toHaveAttribute("href", "/impostazioni");
      await expectTopToBottom([
        page.getByRole("link", { name: /Miele\s*Gatto$/ }),
        settings,
      ]);
      for (const text of [
        "Calendari collegati",
        "Notifiche, privacy, aspetto",
        "Il vostro piano",
      ]) {
        await expect(page.getByText(text)).toHaveCount(0);
      }
      // Each command exists once, as the + of its group: no wide button.
      await expect(
        page.getByRole("button", { name: "Invita una persona" }),
      ).toHaveCount(1);
      await expect(
        page.getByRole("button", { name: "Aggiungi un figlio o un animale" }),
      ).toHaveCount(1);
      await expect(
        page
          .locator(".titolo-gruppo")
          .getByRole("button", { name: "Invita una persona" }),
      ).toHaveCount(1);
    });
  });

  test("CA-11: sul computer la barra, le tessere da quattro, l'h1 nascosto, il + solo in Animali", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Criterio valido a 1280 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const bar = page.getByTestId("barra-alto");
      await expect(bar.getByText("Il tuo Nest", { exact: true })).toBeVisible();
      await expect(
        bar.getByText(
          "Casa Bianchi · 4 persone, 2 animali, 1 invito in attesa",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        bar.getByRole("button", { name: "Invita una persona" }),
      ).toBeVisible();
      await expect(bar.getByRole("link", { name: "Indietro" })).toHaveCount(0);
    });
  });

  test("CA-11 (profilo e h1): il link del profilo ha aria-current, l'unico h1 «Il tuo Nest» è nascosto alla vista", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Criterio valido a 1280 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await expect(
        page.getByRole("link", { name: /^Marco,\s*Il tuo Nest$/ }),
      ).toHaveAttribute("aria-current", "page");

      // One h1, «Il tuo Nest», not seen.
      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toHaveCount(1);
      await expect(h1).toHaveText("Il tuo Nest");
      const box = await h1.boundingBox();
      expect(box === null || (box.width <= 1 && box.height <= 1)).toBe(true);
    });
  });

  test("CA-11 (gruppi): quattro tessere in una riga senza +, la tessera tratteggiata di Giorgia, il + a filo di «Animali», «Impostazioni del Nest» in fondo", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Criterio valido a 1280 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);

      // «Persone»: four tiles in one row, no +.
      const people = group(page, "Persone 4");
      await expect(people.getByRole("button")).toHaveCount(0);
      const tiles = people.getByRole("listitem");
      await expect(tiles).toHaveCount(4);
      const tops = await tiles.evaluateAll((items) =>
        items.map((item) => Math.round(item.getBoundingClientRect().top)),
      );
      expect(new Set(tops).size).toBe(1);

      // «In attesa»: the dashed tile of Giorgia.
      const waiting = group(page, "In attesa 1");
      const tile = waiting.locator(".tessera--attesa");
      await expect(tile).toContainText("Giorgia");
      expect(
        await tile.evaluate((el) => getComputedStyle(el).borderTopStyle),
      ).toBe("dashed");

      // «Animali»: the + on the same line of the title.
      const animals = group(page, "Animali 2");
      const addPlus = animals.getByRole("button", {
        name: "Aggiungi un figlio o un animale",
      });
      await expect(addPlus).toBeVisible();

      const settings = page.getByRole("link", {
        name: /^Impostazioni del Nest/,
      });
      await expect(settings).toContainText(
        "Chi organizza, aspetto, notifiche, privacy",
      );
      await expect(animals).toBeVisible();
      await expect(settings).toBeVisible();
      const last = await animals.boundingBox();
      const bottom = await settings.boundingBox();
      expect(bottom!.y).toBeGreaterThan(last!.y);
    });
  });

  test("#1200 (computer): clic col mouse sul + col fumetto, un solo Esc chiude la finestra", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Il fumetto c'è sul computer");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const add = plus(page, /^Animali/, "Aggiungi un figlio o un animale");
      const balloon = page.locator(".fumetto");
      // A hover before the page is ready would be lost: try again from outside.
      await expect(async () => {
        await page.mouse.move(0, 0);
        await add.hover();
        await expect(balloon).toBeVisible({ timeout: 500 });
      }).toPass();

      await add.click();
      await expect(addDialog(page)).toBeVisible();
      // The window came over the + under the still mouse: no balloon stays to
      // take the first Esc (Esc removes the balloon alone, #1200).
      await expect(balloon).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(addDialog(page)).toHaveCount(0);
    });
  });

  test("CA-39: da una scheda nuova «Indietro» porta a /spazi e non c'è la barra in basso", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await expect(
        page.getByRole("navigation", { name: "Navigazione principale" }),
      ).toHaveCount(0);
      await page.getByRole("link", { name: "Indietro", exact: true }).click();
      await expect(page).toHaveURL(/\/spazi$/);
    });
  });

  test("CA-40: «Propositi di casa» c'è solo se la rotta esiste e sta sopra «Impostazioni del Nest»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const proposals = page.getByRole("link", { name: /^Propositi di casa/ });
      if (hasAppRoute("/propositi")) {
        await expect(proposals).toHaveCount(1);
        const settingsLink = page.getByRole("link", {
          name: /^Impostazioni del Nest/,
        });
        await expect(proposals).toBeVisible();
        await expect(settingsLink).toBeVisible();
        const box = await proposals.boundingBox();
        const settings = await settingsLink.boundingBox();
        expect(box!.y).toBeLessThan(settings!.y);
        // Right above it: nothing else between the two rows.
        expect(settings!.y - box!.y).toBeLessThan(120);
      } else {
        await expect(proposals).toHaveCount(0);
        await expect(page.getByText("Propositi di casa")).toHaveCount(0);
      }
    });
  });

  test("CA-41: il + di «Persone» apre «Chi vuoi invitare?» a chi organizza", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await plus(page, /^Persone/, "Invita una persona").click();
      await expect(inviteDialog(page)).toBeVisible();
      await expect(
        inviteDialog(page).getByText("Chi vuoi invitare?", { exact: true }),
      ).toBeVisible();
    });
  });

  test("CA-41: il + di «Persone» apre il foglio dei figli a chi partecipa, senza «Adulto»", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.laura!, baseURL);
      await plus(page, /^Persone/, "Aggiungi un figlio o un animale").click();
      const sheet = addDialog(page);
      await expect(sheet).toBeVisible();
      await expect(
        sheet.getByRole("button", { name: "Figlio o figlia", pressed: true }),
      ).toBeVisible();
      await expect(sheet.getByText("Adulto", { exact: true })).toHaveCount(0);
    });
  });

  for (const who of ["Marco", "Laura"] as const) {
    test(`CA-42: ${who} tocca il + di «Animali» e si apre il foglio con «Animale» già scelto`, async ({
      page,
      baseURL,
    }) => {
      await withNestA(async (nest) => {
        await openAs(page, who === "Marco" ? nest.marco : nest.laura!, baseURL);
        await plus(page, /^Animali/, "Aggiungi un figlio o un animale").click();
        const sheet = addDialog(page);
        await expect(sheet).toBeVisible();
        await expect(
          sheet.getByRole("button", { name: "Animale", pressed: true }),
        ).toBeVisible();
        await expect(sheet.getByText("Adulto", { exact: true })).toHaveCount(0);
      });
    });
  }

  test("CA-43: senza animali «Animali» non ha il numero, ha il + e «Nessun animale, per ora.»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(
      async (nest) => {
        await openAs(page, nest.marco, baseURL);
        await expect(
          page.getByRole("heading", { level: 2, name: "Animali", exact: true }),
        ).toBeVisible();
        const animals = group(page, "Animali");
        await expect(
          animals.getByRole("button", {
            name: "Aggiungi un figlio o un animale",
          }),
        ).toBeVisible();
        await expect(
          animals.getByText("Nessun animale, per ora.", { exact: true }),
        ).toBeVisible();
      },
      { pets: false },
    );
  });

  test("CA-44: a 768 × 1024 px la disposizione del telefono in una colonna da 640 px al centro", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Si prova una volta, a 768 px");
    await page.setViewportSize({ width: 768, height: 1024 });
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await expect(page.getByRole("link", { name: /Laura$/ })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Invita una persona" }),
      ).toHaveCount(1);
      await expect(
        page.getByRole("button", { name: "Aggiungi un figlio o un animale" }),
      ).toHaveCount(1);
      await expect(page.locator(".tessera")).toHaveCount(0);
      await expect(page.getByText("Casa Bianchi")).toHaveCount(0);
      await expect(page.locator(".nest")).toBeVisible();
      const column = await page.locator(".nest").boundingBox();
      expect(column!.width).toBe(640);
      expect(Math.round(column!.x)).toBe(64);
    });
  });
});

// ---------------------------------------------------------------- invito

test.describe("invito", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: baseURL as string,
    });
  });

  test("CA-12: «Chi vuoi invitare?» col fuoco sul nome, dieci colori, sette spenti, Azzurro scelto", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = inviteDialog(page);
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole("textbox", { name: "Come si chiama" }),
      ).toBeFocused();
      await expect(dialog.getByRole("radio")).toHaveCount(10);
      for (const taken of [
        "Corallo",
        "Glicine",
        "Menta",
        "Blu",
        "Ambra",
        "Cannella",
        "Rosa",
      ]) {
        await expect(
          dialog.getByRole("radio", { name: new RegExp(`^${taken}`) }),
        ).toBeDisabled();
      }
      for (const free of ["Azzurro", "Sabbia", "Ardesia"]) {
        await expect(
          dialog.getByRole("radio", { name: free, exact: true }),
        ).toBeEnabled();
      }
      await expect(
        dialog.getByRole("radio", { name: "Azzurro", exact: true }),
      ).toBeChecked();
      await expect(
        dialog.getByText("Potrà cambiarlo quando entra, tra quelli liberi."),
      ).toBeVisible();
      await expect(
        dialog.getByText("Il link vale 7 giorni e per una persona sola."),
      ).toBeVisible();
    });
  });

  test("CA-13: nome vuoto, nessuna scrittura e «Scrivi il nome per continuare.»", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      const before = (await nest.members()).length;
      await openAs(page, nest.marco, baseURL);
      const writes = await countActions(page, "**/nest");
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = inviteDialog(page);
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      const name = dialog.getByRole("textbox", { name: "Come si chiama" });
      await expect(
        dialog.getByText("Scrivi il nome per continuare."),
      ).toBeVisible();
      await expect(name).toHaveAttribute("aria-invalid", "true");
      expect(writes.count).toBe(0);
      expect((await nest.members()).length).toBe(before);
    });
  });

  test("CA-14: un nome di 41 caratteri incollato ne contiene 40", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const name = inviteDialog(page).getByRole("textbox", {
        name: "Come si chiama",
      });
      await name.fill("x".repeat(41));
      await expect(name).toHaveValue("x".repeat(40));
    });
  });

  test("CA-15: «  Nonna   Rita » con Sabbia, foglio di invio, «In attesa» e fuoco sul +", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = inviteDialog(page);
      await dialog
        .getByRole("textbox", { name: "Come si chiama" })
        .fill("  Nonna   Rita ");
      await dialog.getByRole("radio", { name: "Sabbia", exact: true }).click();
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();

      const send = page.getByRole("dialog", {
        name: "Manda l'invito a Nonna Rita",
      });
      await expect(send).toBeVisible();
      await expect(
        send.getByRole("textbox", { name: "Il tuo messaggio" }),
      ).toHaveValue(
        /^Ciao Nonna Rita, ti invito in casa nostra su FamilyNest: /,
      );

      // What the function received: the name without extra spaces, Sabbia.
      const rita = (await nest.members()).find((m) => m.name === "Nonna Rita");
      expect(rita).toMatchObject({ kind: "adult", color: "lampone" });

      await send.getByRole("button", { name: "Chiudi" }).click();
      await expect(send).toBeHidden();
      const waiting = group(page, "In attesa 2");
      await expect(
        waiting.getByText("Nonna Rita", { exact: true }),
      ).toBeVisible();
      await expect(
        waiting.getByText(SENT_TODAY, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Invita una persona" }),
      ).toBeFocused();
    });
  });

  test("CA-16: WhatsApp apre wa.me con il messaggio cambiato e il link, e il messaggio non si salva", async ({
    page,
    context,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    // The test never reaches the real service.
    await context.route("https://wa.me/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "ok" }),
    );
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = inviteDialog(page);
      await dialog
        .getByRole("textbox", { name: "Come si chiama" })
        .fill("Nonna Rita");
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      const send = page.getByRole("dialog", {
        name: "Manda l'invito a Nonna Rita",
      });
      await send
        .getByRole("textbox", { name: "Il tuo messaggio" })
        .fill("Vieni da noi, ti aspettiamo!");

      const popup = context.waitForEvent("page");
      await send.getByRole("button", { name: /WhatsApp/ }).click();
      const opened = await popup;
      await opened.waitForURL(/^https:\/\/wa\.me\/\?text=/);

      const rita = (await nest.members()).find((m) => m.name === "Nonna Rita");
      const [invitation] = await pendingInvitation(nest.marco, rita!.id);
      const text = new URL(opened.url()).searchParams.get("text");
      expect(text).toBe(
        `Vieni da noi, ti aspettiamo! ${baseURL}/invito/${invitation!.token}`,
      );
      expect(invitation!.message).toBeNull();
    });
  });

  test("CA-17: «Copia il link» mette negli appunti solo il link e dice «Link copiato.»", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = inviteDialog(page);
      await dialog
        .getByRole("textbox", { name: "Come si chiama" })
        .fill("Nonna Rita");
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      const send = page.getByRole("dialog", {
        name: "Manda l'invito a Nonna Rita",
      });
      await send.getByRole("button", { name: /Copia il link/ }).click();
      await expect(
        page.getByText("Link copiato. Mandalo a Nonna Rita dove preferisci."),
      ).toBeVisible();
      const rita = (await nest.members()).find((m) => m.name === "Nonna Rita");
      const [invitation] = await pendingInvitation(nest.marco, rita!.id);
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toBe(`${baseURL}/invito/${invitation!.token}`);
    });
  });

  test("CA-19: il colore preso nel frattempo si spegne, compare l'errore e nessun membro è creato", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = inviteDialog(page);
      await dialog
        .getByRole("textbox", { name: "Come si chiama" })
        .fill("Nonna Rita");
      // Azzurro is the colour chosen: somebody else takes it now.
      await nest.addDirect({
        name: "Intruso",
        kind: "child",
        color: "ceruleo",
      });
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      await expect(
        dialog.getByText(
          "Questo colore l'ha appena preso qualcun altro: scegline un altro.",
        ),
      ).toBeVisible();
      await expect(
        dialog.getByRole("radio", { name: /^Azzurro/ }),
      ).toBeDisabled();
      await expect(dialog).toBeVisible();
      expect((await nest.members()).some((m) => m.name === "Nonna Rita")).toBe(
        false,
      );

      // With no colour chosen but others still free, a second tap keeps the
      // colour error, never says «al completo», and the focus stays on the grid.
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      await expect(
        dialog.getByText(
          "Questo colore l'ha appena preso qualcun altro: scegline un altro.",
        ),
      ).toBeVisible();
      await expect(dialog.getByText(HOUSEHOLD_FULL_MESSAGE)).toHaveCount(0);
      await expect(
        dialog.getByRole("radio").and(page.locator(":focus")),
      ).toHaveCount(1);
    });
  });

  test("CA-20: con dieci membri i + non aprono nessun modulo e compare l'avviso", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await nest.addDirect({ name: "Ada", kind: "child", color: "ceruleo" });
      await nest.addDirect({ name: "Bea", kind: "child", color: "lampone" });
      await nest.addDirect({ name: "Cleo", kind: "child", color: "basilico" });
      expect((await nest.members()).length).toBe(10);
      await openAs(page, nest.marco, baseURL);
      const notice = page.getByText(HOUSEHOLD_FULL_MESSAGE).first();

      await plus(page, /^Persone/, "Invita una persona").click();
      await expect(notice).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await plus(page, /^Animali/, "Aggiungi un figlio o un animale").click();
      await expect(notice).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  });

  test("CA-20 (computer): con dieci membri «Invita una persona» della barra non apre nulla", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Criterio valido a 1280 px");
    await withNestA(async (nest) => {
      await nest.addDirect({ name: "Ada", kind: "child", color: "ceruleo" });
      await nest.addDirect({ name: "Bea", kind: "child", color: "lampone" });
      await nest.addDirect({ name: "Cleo", kind: "child", color: "basilico" });
      await openAs(page, nest.marco, baseURL);
      await page
        .getByTestId("barra-alto")
        .getByRole("button", { name: "Invita una persona" })
        .click();
      await expect(
        page.getByText(HOUSEHOLD_FULL_MESSAGE).first(),
      ).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  });

  test("CA-21: errore di rete su invite_adult, il modulo resta aperto con i valori e dice l'errore", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = inviteDialog(page);
      const name = dialog.getByRole("textbox", { name: "Come si chiama" });
      await name.fill("Nonna Rita");
      await cutActions(page, "**/nest");
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      await expect(
        dialog.getByText(
          "Non siamo riusciti a preparare l'invito. Controlla la connessione e riprova.",
        ),
      ).toBeVisible();
      await expect(dialog).toBeVisible();
      await expect(name).toHaveValue("Nonna Rita");
      await expect(
        dialog.getByRole("radio", { name: "Azzurro", exact: true }),
      ).toBeChecked();
      expect((await nest.members()).some((m) => m.name === "Nonna Rita")).toBe(
        false,
      );
    });
  });

  test("CA-22: sul computer la finestra non ha il campo mail e «Copia il link» crea un solo invito anche toccato due volte", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isComputer(info.project.name), "Criterio valido a 1280 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page
        .getByTestId("barra-alto")
        .getByRole("button", { name: "Invita una persona" })
        .click();
      const dialog = inviteDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByLabel(/mail/i)).toHaveCount(0);
      await dialog
        .getByRole("textbox", { name: "Come si chiama" })
        .fill("Nonno Piero");
      const copy = dialog.getByRole("button", { name: "Copia il link" });
      await copy.click();
      await expect(page.getByText(/Link copiato\./)).toBeVisible();
      await copy.click();

      const piero = (await nest.members()).filter(
        (m) => m.name === "Nonno Piero",
      );
      expect(piero).toHaveLength(1);
      expect(await pendingInvitation(nest.marco, piero[0]!.id)).toHaveLength(1);
    });
  });

  test("CA-23: «Manda di nuovo» su un invito valido mostra lo stesso link e la stessa scadenza", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      const [before] = await pendingInvitation(
        nest.marco,
        nest.ids["Giorgia"]!,
      );
      await openAs(page, nest.marco, baseURL);
      await page
        .getByRole("button", { name: "Manda di nuovo l'invito a Giorgia" })
        .click();
      const send = page.getByRole("dialog", {
        name: "Manda l'invito a Giorgia",
      });
      await expect(send).toBeVisible();
      await send.getByRole("button", { name: /Copia il link/ }).click();
      await expect(page.getByText(/Link copiato\./)).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        `${baseURL}/invito/${before!.token}`,
      );
      const after = await pendingInvitation(nest.marco, nest.ids["Giorgia"]!);
      expect(after).toHaveLength(1);
      expect(after[0]!.token).toBe(before!.token);
      expect(after[0]!.expires_at).toBe(before!.expires_at);
    });
  });

  test("CA-24: «Manda di nuovo» su un invito scaduto ne crea uno solo, nuovo, di 7 giorni, e revoca il vecchio", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(
      async (nest) => {
        const [old] = await pendingInvitation(nest.marco, nest.ids["Giorgia"]!);
        await openAs(page, nest.marco, baseURL);
        await page
          .getByRole("button", { name: "Manda di nuovo l'invito a Giorgia" })
          .click();
        await expect(
          page.getByRole("dialog", { name: "Manda l'invito a Giorgia" }),
        ).toBeVisible();

        const pending = await pendingInvitation(
          nest.marco,
          nest.ids["Giorgia"]!,
        );
        expect(pending).toHaveLength(1);
        expect(pending[0]!.token).not.toBe(old!.token);
        const days =
          (Date.parse(pending[0]!.expires_at) - Date.now()) / 86_400_000;
        expect(days).toBeGreaterThan(6.9);
        expect(days).toBeLessThan(7.1);
        const all = await allInvitations(nest.marco, nest.ids["Giorgia"]!);
        expect(all.find((row) => row.id === old!.id)?.status).toBe("revoked");
      },
      { giorgia: "expired" },
    );
  });

  test("CA-25: «Annulla l'invito» con conferma toglie Giorgia, libera il colore e spegne il vecchio link", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!isPhone(info.project.name), "Criterio valido a 390 px");
    await withNestA(async (nest) => {
      const [old] = await pendingInvitation(nest.marco, nest.ids["Giorgia"]!);
      await openAs(page, nest.marco, baseURL);
      await page
        .getByRole("button", { name: "Annulla l'invito a Giorgia" })
        .click();
      const confirm = page.getByRole("alertdialog");
      await expect(confirm).toBeVisible();
      await confirm
        .getByRole("button", { name: "Annulla l'invito", exact: true })
        .click();

      await expect(page.getByText("Invito annullato.")).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 2, name: /^In attesa/ }),
      ).toHaveCount(0);
      await expect(page.getByText("Giorgia", { exact: true })).toHaveCount(0);

      expect((await nest.members()).some((m) => m.name === "Giorgia")).toBe(
        false,
      );
      const { data } = await nest.marco.admin
        .from("invitations")
        .select("id")
        .eq("token", old!.token);
      expect(data).toEqual([]);

      // The colour is free again.
      await plus(page, /^Persone/, "Invita una persona").click();
      await expect(
        inviteDialog(page).getByRole("radio", { name: "Rosa", exact: true }),
      ).toBeEnabled();
    });
  });
});

// --------------------------------------------------------------- aggiungi

test.describe("aggiungi un figlio o un animale", () => {
  test("CA-33: Laura aggiunge Fiocco, gatto, dal + di «Animali» e compare dopo Miele con «Animali 3»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.laura!, baseURL);
      await plus(page, /^Animali/, "Aggiungi un figlio o un animale").click();
      const sheet = addDialog(page);
      await sheet.getByText("Gatto", { exact: true }).click();
      await sheet.getByRole("textbox", { name: "Nome" }).fill("Fiocco");
      await sheet
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();

      await expect(
        page.getByRole("heading", { level: 2, name: "Animali 3" }),
      ).toBeVisible();
      const animals = group(page, "Animali 3");
      const names = await animals.getByRole("link").allInnerTexts();
      const order = names.map((text) =>
        ["Biscotto", "Miele", "Fiocco"].find((n) => text.includes(n)),
      );
      expect(order).toEqual(["Biscotto", "Miele", "Fiocco"]);

      const fiocco = (await nest.members()).find((m) => m.name === "Fiocco");
      expect(fiocco).toMatchObject({ kind: "pet" });
      const { data } = await nest.marco.admin
        .from("pet_profiles")
        .select("species")
        .eq("member_id", fiocco!.id)
        .single();
      expect(data?.species).toBe("cat");
    });
  });
});

// ------------------------------------------------------ errore e isolamento

test.describe("errore e isolamento", () => {
  test("CA-34: la pagina controlla il Nest prima di leggere e, se una lettura fallisce, mostra solo l'errore con «Riprova»", async () => {
    // A failed read happens on the server, between the app and the database:
    // the browser cannot make it fail, and the app has no hook for tests.
    // The test checks the code that decides it (see the note of the PR).
    const root = process.cwd();
    const page = readFileSync(
      join(root, "src/app/(app)/nest/page.tsx"),
      "utf8",
    );
    const guard = page.indexOf("await requireNest()");
    expect(guard).toBeGreaterThan(-1);
    expect(page.indexOf("loadNest(")).toBeGreaterThan(guard);
    expect(page).toMatch(/if \(!data\) return <NestError/);
    expect(page).not.toMatch(
      /SUPABASE_SECRET_KEY|supabase\/admin|createAdminClient/,
    );

    const data = readFileSync(
      join(root, "src/components/nest/data.ts"),
      "utf8",
    );
    // Each of the reads returns null on error: no partial content.
    const reads = data.match(/\.(error)\) return null/g) ?? [];
    expect(reads.length).toBeGreaterThanOrEqual(3);
    expect(data).toMatch(/householdError \|\| !householdId\) return null/);

    const view = readFileSync(
      join(root, "src/components/nest/NestError.tsx"),
      "utf8",
    );
    expect(view).toContain("ErrorMain");
    expect(view).toContain("router.refresh()");
    const pageError = readFileSync(
      join(root, "src/components/ui/PageError/PageError.tsx"),
      "utf8",
    );
    expect(pageError).toContain("Riprova");
    // The name of the Nest is read by the page only after the guard and is
    // never written by the error: it shows only in NestView.
    expect(view).not.toMatch(/nestName|barLine|BarSubtitle/);
  });

  test("CA-36: Paolo del Nest B vede solo sé stesso e nessuna risposta contiene nomi o id del Nest A", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await withAlone(
        async (paolo) => {
          const answers = recordAnswers(page);
          await openAs(page, paolo, baseURL);
          await expect(group(page, "Persone 1")).toBeVisible();
          await expect(
            group(page, "Persone 1").getByRole("link", { name: /Paolo/ }),
          ).toBeVisible();
          await expect(
            page.getByRole("heading", { level: 2, name: /^In attesa/ }),
          ).toHaveCount(0);

          const bodies = await answers.text();
          const forbidden = [
            "Marco",
            "Laura",
            "Sofia",
            "Tommaso",
            "Biscotto",
            "Miele",
            "Giorgia",
            "Casa Bianchi",
            nest.householdId,
            nest.marco.id,
            ...Object.values(nest.ids),
          ];
          for (const text of forbidden) {
            expect(
              bodies,
              `Le risposte non devono contenere ${text}`,
            ).not.toContain(text);
          }
        },
        { member: "Paolo", nest: "Casa Verdi" },
      );
    });
  });

  test("CA-37: Paolo non rinnova l'invito di Giorgia né cancella la sua riga, e nel Nest A non cambia nulla", async () => {
    await withNestA(async (nest) => {
      await withAlone(
        async (paolo) => {
          const giorgiaId = nest.ids["Giorgia"]!;
          const [before] = await pendingInvitation(nest.marco, giorgiaId);

          const renewed = await paolo.client.rpc("renew_invitation", {
            p_member_id: giorgiaId,
          });
          expect(renewed.error).not.toBeNull();

          const removed = await paolo.client
            .from("household_members")
            .delete({ count: "exact" })
            .eq("id", giorgiaId);
          expect(removed.error !== null || removed.count === 0).toBe(true);

          const after = await pendingInvitation(nest.marco, giorgiaId);
          expect(after).toHaveLength(1);
          expect(after[0]!.token).toBe(before!.token);
          expect(after[0]!.expires_at).toBe(before!.expires_at);
          expect((await nest.members()).some((m) => m.name === "Giorgia")).toBe(
            true,
          );
        },
        { member: "Paolo", nest: "Casa Verdi" },
      );
    });
  });
});
