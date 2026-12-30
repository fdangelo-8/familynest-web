import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";
import {
  FIXED_NOW,
  LINK_EXPIRES_AT,
  answerListReads,
  answerPublicReads,
  openPublic,
  openWishlist,
  pinLinkExpiry,
  wishNest,
  type WishNest,
} from "../fixtures/lista-desideri-visuale";

// PR #279 (#32 and #33): axe on every state of the wish list of a child and of
// the public page, plus the keyboard (order of the focus, visible ring, no trap
// in the sheet, Esc and return of the focus) and the 44 px touch areas at 390 px.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

const focusedName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "";
    return (el.getAttribute("aria-label") ?? el.textContent ?? "")
      .replace(/\s+/g, " ")
      .trim();
  });

const focusRingVisible = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    const s = getComputedStyle(el);
    return (
      (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
      s.boxShadow !== "none"
    );
  });

/** Tab until the focused element is the one asked, at most `max` times. */
async function tabTo(page: Page, target: Locator, max = 40) {
  const handle = await target.elementHandle();
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    const there = await page.evaluate(
      (el) => document.activeElement === el,
      handle,
    );
    if (there) return i + 1;
  }
  throw new Error("Il fuoco non ha raggiunto l'elemento");
}

/**
 * The area of touch is at least 44 x 44 px: the points of a 44 px square
 * centred on the control hit the control itself (LEZIONI: `elementFromPoint`,
 * not `boundingBox`).
 */
async function touchArea(locator: Locator, label: string) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const result = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const bad: string[] = [];
    for (const dx of [-21, 0, 21]) {
      for (const dy of [-21, 0, 21]) {
        const hit = document.elementFromPoint(cx + dx, cy + dy);
        if (!hit || !(el === hit || el.contains(hit) || hit.contains(el))) {
          bad.push(`${dx},${dy}`);
        }
      }
    }
    return { bad, w: Math.round(r.width), h: Math.round(r.height) };
  });
  expect(result.bad, `${label} (${result.w}x${result.h})`).toEqual([]);
}

test.describe("con un utente usa e getta", () => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);

  let user: ThrowawayUser | null = null;
  test.afterEach(async () => {
    await user?.remove();
    user = null;
  });

  async function parents(
    page: Page,
    options: Parameters<typeof wishNest>[1] = {},
  ): Promise<WishNest> {
    const nest = await wishNest(page, { login: true, ...options });
    user = nest.user;
    await pinLinkExpiry(page, LINK_EXPIRES_AT);
    await openWishlist(page, nest.childId);
    return nest;
  }

  const addButton = (page: Page) =>
    page.getByRole("button", { name: /^Aggiungi un'idea per / });
  const shareButton = (page: Page) =>
    page.getByRole("button", { name: "Condividi la lista", exact: true });

  // ---- axe: parents' page ----------------------------------------------

  test("axe: lista con idee e link attivo", async ({ page }) => {
    await parents(page, { share: "attivo" });
    await axe(page);
  });

  test("axe: lista con le foto", async ({ page }) => {
    await parents(page, { ideas: "mockup-con-foto", share: "attivo" });
    await axe(page);
  });

  test("axe: lista vuota", async ({ page }) => {
    await parents(page, { ideas: "nessuna" });
    await axe(page);
  });

  test("axe: tutte le idee già prese", async ({ page }) => {
    await parents(page, { ideas: "tutte-prese", share: "attivo" });
    await axe(page);
  });

  test("axe: mai condivisa", async ({ page }) => {
    await parents(page, { share: "mai" });
    await axe(page);
  });

  test("axe: senza data di nascita", async ({ page }) => {
    await parents(page, { birth: null });
    await axe(page);
  });

  test("axe: foglio «Nuova idea»", async ({ page }) => {
    await parents(page, { share: "attivo" });
    await addButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Nuova idea per Sofia" });
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
  });

  test("axe: foglio «Nuova idea» con errore", async ({ page }) => {
    await parents(page, { share: "attivo" });
    await addButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Nuova idea per Sofia" });
    await dialog.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(
      dialog.getByText("Scrivi che cosa vorrebbe Sofia."),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
  });

  // ---- A15 part 3 (#1012): the page of an idea, the panel, the sheet and the
  // confirmations ----------------------------------------------------------

  const isMobile = () => test.info().project.name === "mobile";

  /** Opens the page of an idea (390 px) or its panel over the list (1280 px). */
  async function openIdea(page: Page, title: string): Promise<WishNest> {
    const nest = await wishNest(page, { login: true, share: "attivo" });
    user = nest.user;
    const { data, error } = await nest.user.admin
      .from("wishlist_items")
      .select("id")
      .eq("household_id", nest.householdId)
      .eq("title", title)
      .single();
    if (error || !data) throw new Error("Idea di prova non trovata");
    await expect(async () => {
      await page.goto(`/figli/${nest.childId}/lista-desideri/${data.id}`);
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    await waitForAnimationsToEnd(page);
    return nest;
  }

  const modifyButton = (page: Page) =>
    page.getByRole("button", { name: "Modifica", exact: true });

  test("axe: idea libera (390) e pannello (1280)", async ({ page }) => {
    await openIdea(page, "Diario segreto con lucchetto");
    await axe(page);
  });

  test("axe: idea prenotata", async ({ page }) => {
    await openIdea(page, "Casco per la bici");
    await axe(page);
  });

  test("axe: foglio «Modifica l'idea», normale e con errore", async ({
    page,
  }) => {
    await openIdea(page, "Diario segreto con lucchetto");
    await modifyButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Modifica l'idea" });
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
    await dialog.getByLabel("Che cosa", { exact: true }).fill("");
    await dialog.getByRole("button", { name: "Salva", exact: true }).click();
    const error = dialog.getByText("Scrivi che cosa vorrebbe Sofia.");
    await expect(error).toBeVisible();
    await expect(
      dialog.getByLabel("Che cosa", { exact: true }),
    ).toHaveAttribute("aria-describedby", /.+/);
    await axe(page);
  });

  test("axe: conferme «Elimina» e «Segna come ricevuto»", async ({ page }) => {
    await openIdea(page, "Casco per la bici");
    const remove = isMobile()
      ? page.getByRole("button", { name: "Elimina l'idea", exact: true })
      : page.getByRole("button", { name: "Elimina", exact: true });
    await remove.click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toBeHidden();

    await page
      .getByRole("button", { name: "Segna come ricevuto", exact: true })
      .click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
  });

  test("tastiera a 390 px: ordine del fuoco della pagina dell'idea e Esc dal foglio", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "ordine della pagina telefono");
    // An idea with a link of the shop: «Apri» is in the order (CA-24).
    await openIdea(page, "Diario segreto con lucchetto");
    await tabTo(page, page.getByRole("link", { name: "Indietro" }));
    const order: string[] = [];
    for (let i = 0; i < 8; i++) {
      const name = await focusedName(page);
      order.push(name);
      expect(await focusRingVisible(page), name).toBe(true);
      if (name === "Elimina l'idea") break;
      await page.keyboard.press("Tab");
    }
    expect(order).toEqual([
      "Indietro",
      "Modifica",
      "Apri Feltrinelli, si apre in una nuova scheda",
      "Segna come ricevuto",
      "Elimina l'idea",
    ]);

    await modifyButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("dialog", { name: "Modifica l'idea" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Modifica l'idea" }),
    ).toBeHidden();
    await expect(modifyButton(page)).toBeFocused();
  });

  test("aree di tocco a 390 px: pagina dell'idea", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "solo telefono");
    await openIdea(page, "Casco per la bici");
    await touchArea(modifyButton(page), "Modifica");
    await touchArea(
      page.getByRole("button", { name: "Segna come ricevuto", exact: true }),
      "Segna come ricevuto",
    );
    await touchArea(
      page.getByRole("button", { name: "Elimina l'idea", exact: true }),
      "Elimina l'idea",
    );
  });

  const shareSheet = (page: Page) =>
    page.getByRole("dialog", { name: "Condividi la lista di Sofia" });

  test("CA-21: axe sul foglio «Condividi» (finestra a 1280), acceso, spento e con errore", async ({
    page,
  }) => {
    await parents(page, { share: "attivo" });
    await shareButton(page).click();
    const sheet = shareSheet(page);
    const linkSwitch = sheet.getByRole("switch", {
      name: "Link acceso",
      exact: true,
    });
    await expect(linkSwitch).toHaveAttribute("aria-checked", "true");
    await waitForAnimationsToEnd(page);
    await axe(page);

    await linkSwitch.click();
    await expect(linkSwitch).toHaveAttribute("aria-checked", "false");
    await waitForAnimationsToEnd(page);
    await axe(page);

    await page.context().setOffline(true);
    await linkSwitch.click();
    await expect(sheet.getByRole("alert")).toContainText(
      "Non siamo riusciti ad accendere il link.",
    );
    await waitForAnimationsToEnd(page);
    await axe(page);
    await page.context().setOffline(false);

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(shareButton(page)).toBeFocused();
  });

  test("axe: «Condividi» con copia a mano", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: () => Promise.reject(new Error("no")) },
        configurable: true,
      });
    });
    await parents(page, { share: "mai" });
    await shareButton(page).click();
    await shareSheet(page)
      .getByRole("button", { name: "Copia il link", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Il link della lista" }),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
  });

  test("axe: caricamento", async ({ page }) => {
    const nest = await wishNest(page, { login: true, share: "attivo" });
    user = nest.user;
    let release: () => void = () => {};
    const hold = new Promise<void>((resolve) => (release = resolve));
    await answerListReads(page, { hold });
    try {
      const asked = page.waitForRequest(
        (r) => /\/rest\/v1\/wishlists/.test(r.url()) && r.method() === "GET",
      );
      await page.goto(`/figli/${nest.childId}/lista-desideri`);
      await asked;
      // The columns of a computer carry the label more than once.
      await expect(
        page.getByText("Caricamento in corso").first(),
      ).toBeAttached();
      await axe(page);
    } finally {
      release();
    }
  });

  test("axe: errore della pagina", async ({ page }) => {
    const nest = await wishNest(page, { login: true });
    user = nest.user;
    await answerListReads(page, "error");
    await expect(async () => {
      await page.goto(`/figli/${nest.childId}/lista-desideri`);
      await expect(
        page.getByRole("heading", { name: "Le liste non si sono caricate" }),
      ).toBeVisible({ timeout: 15_000 });
    }).toPass({ timeout: 60_000 });
    await axe(page);
  });

  test("axe: offline con la pagina aperta", async ({ page }) => {
    await parents(page, { share: "attivo" });
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.getByText(/^Sei offline\./)).toBeVisible();
    await axe(page);
  });

  // ---- keyboard: parents' page ------------------------------------------

  test("tastiera: fuoco, anello visibile, foglio senza trappola", async ({
    page,
  }, info) => {
    await parents(page, { share: "attivo" });
    // The rows are links from part 3 of A15 (#1012): the order is «Condividi»,
    // the occasions, the «+» of «Idee regalo», the six rows.
    await tabTo(page, shareButton(page));
    const order: string[] = [];
    for (let i = 0; i < 24; i++) {
      const name = await focusedName(page);
      order.push(name);
      expect(await focusRingVisible(page), name).toBe(true);
      if (/^Puzzle da 1000 pezzi/.test(name)) break;
      await page.keyboard.press("Tab");
    }
    // The whole order, so that a stop more or less is seen. The date of the
    // birthday pill is left out of its name.
    // On the computer «Condividi la lista» is in the top bar, and the stops
    // between it and the page are the bar's own and the row of the child.
    const wide = (page.viewportSize()?.width ?? 0) >= 900;
    expect(
      order.map((name) =>
        name
          .replace(/^Compleanno.*/, "Compleanno")
          .replace(/^Notifiche.*/, "Notifiche")
          .replace(/^Nuova idea.*/, "Nuova idea")
          .replace(/^SSofia.*/, "Sofia")
          // `focusedName` reads the text of the row: only the title is kept
          .replace(
            /^(Diario segreto con lucchetto|Set di acquerelli con pennelli|Cuffie senza fili per bambini|Biglietti per il musical|Casco per la bici|Puzzle da 1000 pezzi).*/,
            "$1",
          ),
      ),
    ).toEqual([
      "Condividi la lista",
      ...(wide ? ["Cerca/", "Notifiche", "Nuova idea", "Sofia"] : []),
      "Compleanno",
      "Natale",
      "Senza occasione",
      "Aggiungi un'idea per Sofia",
      "Diario segreto con lucchetto",
      "Set di acquerelli con pennelli",
      "Cuffie senza fili per bambini",
      "Biglietti per il musical",
      "Casco per la bici",
      "Puzzle da 1000 pezzi",
    ]);

    // The sheet: the focus goes in, stays in, Esc gives it back.
    const opener = addButton(page);
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Nuova idea per Sofia" });
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        return !!d && d.contains(document.activeElement);
      });
      expect(
        inside,
        `Tab ${i + 1} resta nel foglio (${info.project.name})`,
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  /**
   * «Idee regalo» has the focus, on screen, with the ring of the design system
   * (`:focus-visible`: --border-fuoco, --color-fuoco, --space-half).
   */
  async function ideasHaveTheRing(page: Page) {
    const heading = page.getByRole("heading", { name: "Idee regalo" });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport({ ratio: 1 });
    const ring = await heading.evaluate((el) => {
      const probe = document.createElement("div");
      probe.style.cssText =
        "outline: var(--border-fuoco) solid var(--color-fuoco);" +
        "outline-offset: var(--space-half)";
      document.body.append(probe);
      const pick = (s: CSSStyleDeclaration) => ({
        style: s.outlineStyle,
        width: s.outlineWidth,
        color: s.outlineColor,
        offset: s.outlineOffset,
      });
      const result = {
        focusVisible: el.matches(":focus-visible"),
        actual: pick(getComputedStyle(el)),
        expected: pick(getComputedStyle(probe)),
      };
      probe.remove();
      return result;
    });
    expect(ring.focusVisible).toBe(true);
    expect(ring.actual).toEqual(ring.expected);
  }

  test("#1205 tastiera: chiuso «Condividi» a link spento senza idee, l'anello è su «Idee regalo»", async ({
    page,
  }, info) => {
    // A link is made on a list with ideas: they are removed afterwards.
    const nest = await parents(page, { share: "attivo" });
    const removed = await nest.user.admin
      .from("wishlist_items")
      .delete()
      .eq("household_id", nest.householdId);
    expect(removed.error).toBeNull();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Ancora nessuna idea" }).first(),
    ).toBeVisible();
    await tabTo(page, shareButton(page));
    await page.keyboard.press("Enter");
    const sheet = shareSheet(page);
    const linkSwitch = sheet.getByRole("switch", {
      name: "Link acceso",
      exact: true,
    });
    await expect(linkSwitch).toHaveAttribute("aria-checked", "true");
    await waitForAnimationsToEnd(page);
    await linkSwitch.focus();
    await page.keyboard.press("Space");
    await expect(linkSwitch).toHaveAttribute("aria-checked", "false");
    // The switch turns at once, but the sheet stays locked until the write
    // ends: the toast says it has.
    await expect(page.getByText("Link spento.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(shareButton(page)).toHaveCount(0);
    await waitForAnimationsToEnd(page);
    await ideasHaveTheRing(page);
    await page.screenshot({ path: info.outputPath("fuoco-condividi.png") });
    await axe(page);
    await page.emulateMedia({ colorScheme: "dark" });
    await ideasHaveTheRing(page);
    await page.screenshot({
      path: info.outputPath("fuoco-condividi-scuro.png"),
    });
    await axe(page);
  });

  test("#1205 tastiera: dopo «Riprova» l'anello è su «Idee regalo»", async ({
    page,
  }, info) => {
    const nest = await wishNest(page, { login: true });
    user = nest.user;
    await answerListReads(page, "error");
    const retry = page.getByRole("button", { name: "Riprova" });
    await expect(async () => {
      await page.goto(`/figli/${nest.childId}/lista-desideri`);
      await expect(retry).toBeVisible({ timeout: 15_000 });
    }).toPass({ timeout: 60_000 });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await tabTo(page, retry);
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: /^Aggiungi un'idea per / }),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await ideasHaveTheRing(page);
    await page.screenshot({ path: info.outputPath("fuoco-riprova.png") });
    await axe(page);
  });

  test("aree di tocco a 390 px: lista", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "solo su mobile");
    await parents(page, { share: "attivo" });
    await touchArea(shareButton(page), "Condividi");
    await touchArea(addButton(page), "+ di «Idee regalo»");
    await touchArea(
      page.getByRole("link", { name: "Indietro" }),
      "Indietro della barra",
    );
    const pills = page
      .getByRole("main")
      .getByRole("group", { name: "Occasione" })
      .getByRole("button");
    const count = await pills.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await touchArea(pills.nth(i), `pillola ${i + 1}`);
    }
  });

  test("aree di tocco a 390 px: senza data di nascita", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "solo su mobile");
    await parents(page, { birth: null });
    // Without a birth date the page has no «Aggiungila»: only the «+».
    await touchArea(addButton(page), "+ di «Idee regalo»");
  });

  // ---- public page --------------------------------------------------------

  async function publicPage(
    page: Page,
    options: Parameters<typeof wishNest>[1] = {},
  ): Promise<WishNest> {
    const nest = await wishNest(page, { share: "attivo", ...options });
    user = nest.user;
    await openPublic(page, nest.code!);
    return nest;
  }

  const giveButtons = (page: Page) =>
    page.getByRole("button", { name: /^Lo regalo io/ });

  test("axe: pagina pubblica, normale e con le foto", async ({ page }) => {
    await publicPage(page, { ideas: "mockup-con-foto" });
    await axe(page);
  });

  test("#548: axe, pagina pubblica e foglio di un link di Natale", async ({
    page,
  }) => {
    const nest = await wishNest(page, {
      share: "attivo",
      occasion: "christmas",
    });
    user = nest.user;
    await openPublic(page, nest.code!, "Il Natale di Sofia");
    await axe(page);
    await giveButtons(page).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
  });

  test("CA-21: tastiera sul foglio «Condividi», fuoco e interruttore", async ({
    page,
  }) => {
    await parents(page, { share: "attivo" });
    await shareButton(page).focus();
    await page.keyboard.press("Enter");
    const sheet = shareSheet(page);
    await expect(sheet).toBeVisible();
    await waitForAnimationsToEnd(page);
    // The focus enters the sheet and never leaves it.
    const inside = () =>
      page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        return !!d && d.contains(document.activeElement);
      });
    await expect.poll(inside).toBe(true);
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press("Tab");
      expect(await inside(), `Tab ${i + 1}`).toBe(true);
      expect(await focusRingVisible(page), await focusedName(page)).toBe(true);
    }
    // The switch answers to Space and to Enter.
    const linkSwitch = sheet.getByRole("switch", {
      name: "Link acceso",
      exact: true,
    });
    await linkSwitch.focus();
    await page.keyboard.press("Space");
    await expect(linkSwitch).toHaveAttribute("aria-checked", "false");
    await expect(linkSwitch).not.toHaveAttribute("aria-disabled", "true");
    await expect(linkSwitch).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(linkSwitch).toHaveAttribute("aria-checked", "true");
    // The sheet is locked while the link is written: wait before Esc.
    await expect(linkSwitch).not.toHaveAttribute("aria-disabled", "true");
    await expect(linkSwitch).toBeFocused();
    if (test.info().project.name === "mobile") {
      await touchArea(linkSwitch, "Link acceso");
      await touchArea(
        sheet.getByRole("button", { name: "Copia il link", exact: true }),
        "Copia il link",
      );
      await touchArea(
        sheet.getByRole("button", { name: "Manda il link", exact: true }),
        "Manda il link",
      );
    }
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(shareButton(page)).toBeFocused();
  });

  test("#1013: testo al 200%, il foglio «Condividi» non scorre di lato", async ({
    page,
  }) => {
    // As in galleria-200.spec.ts: the text size of the browser, before the page.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    await parents(page, { share: "attivo" });
    await shareButton(page).click();
    const sheet = shareSheet(page);
    await expect(sheet).toBeVisible();
    await waitForAnimationsToEnd(page);
    const problems = await sheet.evaluate((root) => {
      const out: string[] = [];
      const box = root.getBoundingClientRect();
      if (box.left < -1 || box.right > innerWidth + 1) out.push("dialog");
      for (const el of root.querySelectorAll<HTMLElement>("*")) {
        const r = el.getBoundingClientRect();
        if (r.width <= 1) continue;
        if (r.left < box.left - 1 || r.right > box.right + 1) {
          out.push(
            `${el.className} ${Math.round(r.left)}-${Math.round(r.right)}`,
          );
        }
        if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
          const overflow = getComputedStyle(el).overflowX;
          if (overflow === "auto" || overflow === "scroll") {
            out.push(`scorre di lato: ${el.className}`);
          }
        }
      }
      return out;
    });
    expect(problems).toEqual([]);
    for (const name of ["Link acceso", "Copia il link", /^Manda il link/]) {
      const control = sheet
        .getByRole(name === "Link acceso" ? "switch" : "button", { name })
        .first();
      await control.scrollIntoViewIfNeeded();
      await expect(control, String(name)).toBeInViewport({ ratio: 0.99 });
    }
  });

  test("#1013: movimento ridotto, il foglio non si sposta; il fuoco torna dalla X", async ({
    page,
  }) => {
    await parents(page, { share: "attivo" });
    await shareButton(page).click();
    const sheet = shareSheet(page);
    await expect(sheet).toBeVisible();
    const moving = await page.evaluate(() =>
      document.getAnimations().flatMap((animation) => {
        const effect = animation.effect as KeyframeEffect | null;
        const frames = effect?.getKeyframes() ?? [];
        const moves = new Set(
          frames.map((f) => `${f.transform ?? ""}${f.translate ?? ""}`),
        );
        return moves.size > 1 ? [[...moves].join(" > ")] : [];
      }),
    );
    expect(moving).toEqual([]);
    await waitForAnimationsToEnd(page);
    await sheet.getByRole("button", { name: "Chiudi", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(shareButton(page)).toBeFocused();
  });

  test("axe: pagina pubblica, tutto preso", async ({ page }) => {
    await publicPage(page, { ideas: "tutte-prese" });
    await axe(page);
  });

  test("axe: pagina pubblica, senza idee", async ({ page }) => {
    const nest = await wishNest(page, { share: "attivo" });
    user = nest.user;
    await nest.user.admin
      .from("wishlist_items")
      .delete()
      .eq("household_id", nest.householdId);
    await openPublic(page, nest.code!);
    await axe(page);
  });

  test("axe: pagina pubblica, link non attivo", async ({ page }) => {
    const nest = await wishNest(page, { share: "disattivato" });
    user = nest.user;
    await page.goto(`/desideri/${nest.code}`);
    await expect(
      page.getByRole("heading", { name: "Questa lista non è più attiva" }),
    ).toBeVisible();
    await axe(page);
  });

  test("axe: pagina pubblica, errore di caricamento", async ({ page }) => {
    const nest = await wishNest(page, { share: "attivo" });
    user = nest.user;
    await answerPublicReads(page, "error");
    await page.goto(`/desideri/${nest.code}`);
    await expect(
      page.getByRole("heading", { name: "Questa pagina non si è caricata" }),
    ).toBeVisible();
    await axe(page);
  });

  test("axe: pagina pubblica, offline", async ({ page }) => {
    await publicPage(page);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Sei offline" })
        .locator("visible=true"),
    ).toContainText("Sei offline.");
    await axe(page);
  });

  test("axe: foglio «Lo regalo io», con errore e dopo", async ({ page }) => {
    await publicPage(page);
    await giveButtons(page).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
    await dialog.getByRole("button", { name: "Lo regalo io" }).click();
    await expect(
      dialog.getByText(
        "Scrivi il tuo nome, così gli adulti di casa sanno chi lo regala.",
      ),
    ).toBeVisible();
    await axe(page);
    await dialog.getByLabel("Come ti chiami?").fill("Nonno Piero");
    await dialog.getByRole("button", { name: "Lo regalo io" }).click();
    await expect(page.getByText("Segnato a tuo nome.")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
  });

  test("tastiera pubblica: ordine del fuoco, anello, foglio e ritorno", async ({
    page,
  }) => {
    await publicPage(page);
    const first = page
      .getByRole("link", { name: /^Diario segreto con lucchetto/ })
      .locator("visible=true");
    await tabTo(page, first);
    expect(await focusRingVisible(page)).toBe(true);
    await page.keyboard.press("Tab");
    expect(await focusedName(page)).toMatch(/^Lo regalo io/);
    expect(await focusRingVisible(page)).toBe(true);
    await page.keyboard.press("Tab");
    expect(await focusedName(page)).toMatch(/^Set di acquerelli con pennelli/);
    // The sheet.
    const opener = giveButtons(page).first();
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expect(dialog.getByLabel("Come ti chiami?")).toBeFocused();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        return !!d && d.contains(document.activeElement);
      });
      expect(inside, `Tab ${i + 1} resta nel foglio`).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("#702: axe al buio, pagina pubblica e foglio", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await publicPage(page);
    await axe(page);
    await giveButtons(page).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await axe(page);
  });

  test("#702: link privacy, fuoco per ultimo, area di tocco, foglio", async ({
    page,
  }, info) => {
    await publicPage(page);
    const link = page
      .getByRole("link", {
        name: "Informativa sulla privacy, si apre in una nuova scheda",
      })
      .locator("visible=true");
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute("href", "/privacy#chi-regala");
    // Last focusable element of the page.
    const last = await page.evaluate(() => {
      const els = Array.from(
        document.querySelectorAll<HTMLElement>("a[href], button"),
      ).filter((e) => e.offsetParent !== null);
      return els.at(-1)?.getAttribute("href");
    });
    expect(last).toBe("/privacy#chi-regala");
    await tabTo(page, link, 60);
    expect(await focusRingVisible(page)).toBe(true);
    if (info.project.name === "mobile") {
      await touchArea(link, "Informativa sulla privacy");
    }
    // Sheet: field, then the privacy link, then the buttons; no trap.
    await giveButtons(page).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expect(dialog.getByLabel("Come ti chiami?")).toBeFocused();
    await page.keyboard.press("Tab");
    expect(await focusedName(page)).toMatch(/^Informativa sulla privacy/);
    expect(await focusRingVisible(page)).toBe(true);
    await page.keyboard.press("Tab");
    expect(await focusedName(page)).toMatch(/^(Annulla|Lo regalo io)/);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("aree di tocco a 390 px: pagina pubblica", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "solo su mobile");
    await publicPage(page);
    const buttons = giveButtons(page);
    const count = await buttons.count();
    expect(count).toBe(4);
    for (let i = 0; i < count; i++) {
      await touchArea(buttons.nth(i), `Lo regalo io ${i + 1}`);
    }
    const links = page
      .getByRole("link", { name: /sito del negozio/ })
      .locator("visible=true");
    const linkCount = await links.count();
    expect(linkCount).toBeGreaterThan(0);
    for (let i = 0; i < linkCount; i++) {
      await touchArea(links.nth(i), `titolo-link ${i + 1}`);
    }
  });
});
