import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  eventDialogOf,
  eventsOf,
  openEvent,
  toastOf,
} from "../fixtures/aggiungi";
import { save, title } from "../fixtures/aggiungi-impegno";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  CORS,
  expect,
  pauseClock,
  test,
  type CasaNest,
} from "../fixtures/casa";
import { svuotaButton, svuotaSheet, waitSpesaReady } from "../fixtures/spesa";

// Toast: screen reader announcement and «Annulla» from the keyboard (#1202).
// The criteria CA-1…CA-17 are those of the designer on the issue (comment
// 8181408661), plus «Tolto.» after «Annulla» with the network (comment
// 8184182576). CA-16 (real screen readers) is a manual check, not here.
//
// Most cases use the public gallery `/design-system`. The ones that need the
// signed-in app build a throwaway Nest (`casa`, `bianchi`).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const HINT = "Ci arrivi con Alt+Z.";
const REGION =
  'div.zona-toast[role="status"][aria-live="polite"][aria-atomic="true"]';
/** The 6 second toast with «Annulla» of «toast · tastiera» (CA-17). */
const KEYBOARD_TEXT = "Spostato a domani.";

const toast = (page: Page) => page.getByTestId("toast");
const region = (page: Page) => page.locator(".zona-toast");
const undo = (page: Page) =>
  toast(page).getByRole("button", { name: "Annulla", exact: true });
const origin = (page: Page) => page.getByTestId("prova-campo");
const undoCount = (page: Page) => page.getByTestId("toast-annullato");

/** Waits until React has taken over the element (a click before is lost). */
async function hydrated(page: Page, testId: string) {
  await expect
    .poll(() =>
      page
        .getByTestId(testId)
        .evaluate((node) =>
          Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
        ),
    )
    .toBe(true);
}

/** The gallery, with the clock stopped: only `runFor` moves time. */
async function openGallery(page: Page, { stopped = true } = {}) {
  if (stopped) await page.clock.install();
  await page.goto("/design-system");
  await hydrated(page, "toast-mostra");
  if (stopped) await pauseClock(page);
}

/**
 * Shows a toast of the gallery without moving the mouse or the focus, as a
 * page does after a save.
 */
async function show(page: Page, testId: string) {
  await page.getByTestId(testId).dispatchEvent("click");
  await expect(toast(page)).toBeVisible();
}

/** A text field of our own with «latte», focused: where the person is. */
async function focusField(page: Page) {
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.setAttribute("aria-label", "Campo di prova");
    input.dataset.testid = "prova-campo";
    input.value = "latte";
    // The `main` on screen: the app keeps the page before, hidden, in the DOM
    [...document.querySelectorAll("main")]
      .find((node) => node.checkVisibility())!
      .prepend(input);
    input.focus();
  });
  await expect(origin(page)).toBeFocused();
}

async function removeField(page: Page) {
  await origin(page).evaluate((node) => node.remove());
}

/** The tab goes to the background or comes back. */
async function setVisibility(page: Page, state: "hidden" | "visible") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => value,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

const focusedTag = (page: Page) =>
  page.evaluate(() => ({
    tag: document.activeElement?.tagName ?? "",
    inToast: !!document.activeElement?.closest(".zona-toast"),
  }));

/** Records whether each press of the Z key was taken from the browser. */
async function watchZ(page: Page) {
  await page.evaluate(() => {
    const seen: boolean[] = [];
    (window as unknown as { __z: boolean[] }).__z = seen;
    window.addEventListener("keydown", (event) => {
      if (event.code === "KeyZ") seen.push(event.defaultPrevented);
    });
  });
}

const takenZ = (page: Page) =>
  page.evaluate(() => (window as unknown as { __z: boolean[] }).__z);

/**
 * Today of `who`, then «Nuovo impegno» saved with `name`: the real toast
 * «Aggiunto. …» with «Annulla».
 */
async function saveEvent(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  name: string,
) {
  await openEvent(page, baseURL, nest, "Marco");
  await title(page).fill(name);
  await save(page).click();
  // «Aggiunto a martedì 20 ottobre.»: the words depend on who and when
  await expect(toastOf(page)).toContainText("Aggiunto");
  await expect(eventDialogOf(page)).toHaveCount(0);
  // The sheet leaves for the day of the event
  await expect(page).toHaveURL(/\/calendario\/giorno\?giorno=/);
  // The URL changes while a skeleton with its own `main#contenuto` is still on
  // screen: wait for the event in the day, so that `main` is the final one and
  // what a test puts inside it is not thrown away with the skeleton (#1310).
  await expect(
    visibleContent(page).getByRole("link", { name: new RegExp(name) }),
  ).toBeVisible();
}

const visibleContent = (page: Page) =>
  page.locator("main#contenuto").filter({ visible: true });

test.describe("Toast · regione di annuncio", () => {
  test("CA-1: la galleria manda dal server una sola regione, vuota", async ({
    page,
  }) => {
    await openGallery(page, { stopped: false });
    const html = await (await page.request.get("/design-system")).text();
    const found = await page.evaluate(
      ([source, selector]) => {
        const doc = new DOMParser().parseFromString(source!, "text/html");
        return [...doc.querySelectorAll(selector!)].map((n) => n.innerHTML);
      },
      [html, REGION] as const,
    );
    expect(found).toEqual([""]);
  });

  test("CA-1: anche «Oggi» di un utente entrato la manda dal server, vuota", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.signIn(page, baseURL, "Marco");
    const response = await page.request.get("/oggi");
    expect(response.ok()).toBe(true);
    const html = await response.text();
    await page.goto("/design-system");
    const found = await page.evaluate(
      ([source, selector]) => {
        const doc = new DOMParser().parseFromString(source!, "text/html");
        return [...doc.querySelectorAll(selector!)].map((n) => n.innerHTML);
      },
      [html, REGION] as const,
    );
    expect(found).toEqual([""]);
  });

  test("CA-1: stato vuoto, la regione resta nella pagina senza testo prima del toast e dopo", async ({
    page,
  }) => {
    await openGallery(page);
    await expect(page.locator(REGION)).toHaveCount(1);
    await expect(region(page)).toBeEmpty();
    await show(page, "toast-mostra");
    await page.clock.runFor(5100);
    await expect(toast(page)).toHaveCount(0);
    await expect(page.locator(REGION)).toHaveCount(1);
    await expect(region(page)).toBeEmpty();
  });

  test("CA-2: il toast entra nello stesso nodo che c'era già, senza un ruolo suo", async ({
    page,
  }) => {
    await openGallery(page);
    await region(page).evaluate((node) => {
      (node as HTMLElement & { __prova?: number }).__prova = 1;
    });
    await show(page, "toast-mostra");
    expect(
      await toast(page).evaluate(
        (node) =>
          (node.parentElement as HTMLElement & { __prova?: number }).__prova,
      ),
    ).toBe(1);
    await expect(toast(page)).not.toHaveAttribute("role", /.*/);
  });

  test("CA-3: dopo due toast di seguito la regione ha solo il secondo, con un solo ruolo «status»", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    await expect(region(page)).toContainText(KEYBOARD_TEXT);
    await page.getByTestId("toast-mostra-altro").dispatchEvent("click");
    await expect(region(page)).toHaveText(
      "Link copiato. Mandalo a Laura dove preferisci.",
    );
    await expect(toast(page)).toHaveCount(1);
    await expect(
      page.getByRole("status").filter({ hasText: "Link copiato" }),
    ).toHaveCount(1);
    await expect(
      page.getByRole("status").filter({ hasText: KEYBOARD_TEXT }),
    ).toHaveCount(0);
  });

  test("CA-4: la regione non ha stile né misure, è il toast a essere fisso", async ({
    page,
  }) => {
    // The visual references prove «no pixel changes»; this guards the cause.
    await openGallery(page);
    await expect(region(page)).toHaveAttribute("class", "zona-toast");
    await show(page, "toast-mostra");
    const layout = await region(page).evaluate((node) => ({
      height: node.getBoundingClientRect().height,
      position: getComputedStyle(node).position,
      display: getComputedStyle(node).display,
      toast: getComputedStyle(node.firstElementChild!).position,
    }));
    expect(layout).toEqual({
      height: 0,
      position: "static",
      display: "block",
      toast: "fixed",
    });
  });
});

test.describe("Toast · tastiera", () => {
  test("CA-5: Alt+Z da un campo porta su «Annulla», il campo non cambia e il conto si ferma", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await show(page, "toast-mostra-tastiera");
    await watchZ(page);
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await expect(origin(page)).toHaveValue("latte");
    expect(await takenZ(page)).toEqual([true]);
    await page.clock.runFor(30_000);
    await expect(toast(page)).toBeVisible();
  });

  test("CA-5: sul Mac Opzione+Z scrive «Ω», conta il tasto fisico", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await show(page, "toast-mostra-tastiera");
    await origin(page).dispatchEvent("keydown", {
      key: "Ω",
      code: "KeyZ",
      altKey: true,
    });
    await expect(undo(page)).toBeFocused();
  });

  test("CA-6: un secondo Alt+Z riporta il fuoco sul campo", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await show(page, "toast-mostra-tastiera");
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await page.keyboard.press("Alt+z");
    await expect(origin(page)).toBeFocused();
    await expect(origin(page)).toHaveValue("latte");
    await expect(toast(page)).toBeVisible();
  });

  test("CA-7: Esc riporta il fuoco, il toast resta ancora almeno 3 secondi", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await show(page, "toast-mostra-tastiera");
    // 1 second left of the 6
    await page.clock.runFor(5000);
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(origin(page)).toBeFocused();
    await page.clock.runFor(2900);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-8: Invio su «Annulla» annulla una volta sola e riporta il fuoco sul campo", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await show(page, "toast-mostra-tastiera");
    await page.keyboard.press("Alt+z");
    await page.keyboard.press("Enter");
    await expect(toast(page)).toHaveCount(0);
    await expect(undoCount(page)).toHaveText("Annullato: 1");
    await expect(origin(page)).toBeFocused();
  });

  test("CA-8: se il campo non c'è più il fuoco va sul contenuto della galleria, mai sul body", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await show(page, "toast-mostra-tastiera");
    await page.keyboard.press("Alt+z");
    await removeField(page);
    await page.keyboard.press("Enter");
    await expect(toast(page)).toHaveCount(0);
    await expect(page.locator("main")).toBeFocused();
  });

  test("CA-8: partendo dal body, Esc non ci lascia il fuoco", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    expect((await focusedTag(page)).tag).toBe("BODY");
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("main")).toBeFocused();
    await expect(toast(page)).toBeVisible();
  });

  test("CA-8: in una pagina senza un main che prende il fuoco va sul primo controllo, non sul body", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await page
      .locator("main")
      .evaluate((node) => node.removeAttribute("tabindex"));
    await show(page, "toast-mostra-tastiera");
    await page.keyboard.press("Alt+z");
    await removeField(page);
    await page.keyboard.press("Enter");
    await expect(toast(page)).toHaveCount(0);
    const focused = await focusedTag(page);
    expect(focused.tag).not.toBe("BODY");
    expect(focused.inToast).toBe(false);
  });

  test("CA-8: un toast sostituito mentre il fuoco è su «Annulla» restituisce il fuoco", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await show(page, "toast-mostra-tastiera");
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await page.getByTestId("toast-mostra-altro").dispatchEvent("click");
    await expect(region(page)).toContainText("Link copiato");
    await expect(origin(page)).toBeFocused();
  });

  test("CA-8: nell'app, con l'impegno vero, Invio annulla e senza il campo di partenza il fuoco va su main#contenuto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saveEvent(page, baseURL, casa, "Dentista");
    await pauseClock(page);
    await focusField(page);
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await removeField(page);
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(0);
    await expect(toast(page)).toContainText("Tolto.");
    await expect(visibleContent(page)).toBeFocused();
  });

  test("CA-8: dopo un cambio di pagina, con la copia nascosta di quella di prima, il fuoco va sul main#contenuto che si vede", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saveEvent(page, baseURL, casa, "Dentista");
    // The countdown waits while we move to Today
    await setVisibility(page, "hidden");
    await page
      .getByRole("link", { name: "Oggi", exact: true })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/oggi$/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /^(Buongiorno|Buon pomeriggio|Buona sera|Buona notte|Eccoti)/,
      }),
    ).toBeVisible();
    await expect(toast(page)).toContainText("Aggiunto");
    await focusField(page);
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await removeField(page);
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(0);
    await expect(visibleContent(page)).toBeFocused();
  });

  test("CA-9: senza toast e con un toast senza azione Alt+Z resta al browser", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await watchZ(page);
    await page.keyboard.press("Alt+z");
    await expect(origin(page)).toBeFocused();
    await show(page, "toast-mostra-altro");
    await page.keyboard.press("Alt+z");
    await expect(origin(page)).toBeFocused();
    expect(await takenZ(page)).toEqual([false, false]);
  });

  test("CA-9: con un foglio aperto Alt+Z non sposta il fuoco e resta al browser", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    await page.getByTestId("foglio-apri").dispatchEvent("click");
    const sheet = page.getByRole("dialog", { name: "Aggiungi" });
    await expect(sheet).toBeVisible();
    const field = sheet.getByRole("textbox", { name: "Titolo" });
    await field.focus();
    await watchZ(page);
    await page.keyboard.press("Alt+z");
    await expect(field).toBeFocused();
    expect(await takenZ(page)).toEqual([false]);
  });

  test("CA-9: con Ctrl, Cmd o Maiusc insieme non è la scorciatoia", async ({
    page,
  }) => {
    await openGallery(page);
    await focusField(page);
    await show(page, "toast-mostra-tastiera");
    await watchZ(page);
    for (const keys of ["Control+Alt+z", "Meta+Alt+z", "Shift+Alt+z"]) {
      await page.keyboard.press(keys);
      await expect(origin(page), keys).toBeFocused();
    }
    expect(await takenZ(page)).toEqual([false, false, false]);
  });

  test("CA-10: con le scorciatoie a una lettera spente Alt+Z funziona ancora, su computer e a 390 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    // Both projects run this: 1280 px and 390 px with a keyboard.
    await page.addInitScript(() => {
      window.localStorage.setItem("single-letter-shortcuts", "off");
    });
    await saveEvent(page, baseURL, casa, "Dentista");
    // Off indeed: «O» does not go to Today
    await page.keyboard.press("o");
    await focusField(page);
    await expect(page).toHaveURL(/\/calendario\/giorno/);
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
  });

  test("CA-11: con la scheda nascosta il toast resta, poi ha il tempo che restava", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    await page.clock.runFor(2000);
    await setVisibility(page, "hidden");
    await page.clock.runFor(30_000);
    await expect(toast(page)).toBeVisible();
    await setVisibility(page, "visible");
    // 4 seconds were left
    await page.clock.runFor(3900);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-11: tornata la scheda restano almeno 3 secondi", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    await page.clock.runFor(5000);
    await setVisibility(page, "hidden");
    await page.clock.runFor(30_000);
    await setVisibility(page, "visible");
    await page.clock.runFor(2900);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-11: un toast nato a scheda nascosta aspetta che torni", async ({
    page,
  }) => {
    await openGallery(page);
    await setVisibility(page, "hidden");
    await show(page, "toast-mostra-tastiera");
    await page.clock.runFor(30_000);
    await expect(toast(page)).toBeVisible();
    await setVisibility(page, "visible");
    await page.clock.runFor(6100);
    await expect(toast(page)).toHaveCount(0);
  });
});

test.describe("Toast · suggerimento", () => {
  test("CA-12: dopo un tasto la regione finisce con il suggerimento, e «Annulla» è descritto dal testo", async ({
    page,
  }) => {
    await openGallery(page);
    await page.keyboard.press("Shift");
    await show(page, "toast-mostra-tastiera");
    await expect(region(page)).toHaveText(new RegExp(`Alt\\+Z\\.$`));
    await expect(toast(page).getByText(HINT)).toHaveCount(1);
    await expect(undo(page)).toHaveAttribute("aria-keyshortcuts", "Alt+Z");
    await expect(undo(page)).toHaveAccessibleDescription(KEYBOARD_TEXT);
  });

  test("CA-12: senza nessun tasto premuto il suggerimento non c'è", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    await expect(undo(page)).toBeVisible();
    await expect(region(page)).not.toContainText(HINT);
  });

  test("CA-12: un toast senza azione non ha il suggerimento, anche dopo un tasto", async ({
    page,
  }) => {
    await openGallery(page);
    await page.keyboard.press("Shift");
    await show(page, "toast-mostra-altro");
    await expect(region(page)).toContainText("Link copiato");
    await expect(region(page)).not.toContainText(HINT);
  });

  test.describe("col tocco", () => {
    test.use({ hasTouch: true });

    test("CA-12: con il solo tocco il suggerimento non c'è", async ({
      page,
    }) => {
      await openGallery(page, { stopped: false });
      await page.getByTestId("toast-mostra-tastiera").tap();
      await expect(undo(page)).toBeVisible();
      await expect(region(page)).not.toContainText(HINT);
      await expect(undo(page)).toHaveAttribute("aria-keyshortcuts", "Alt+Z");
    });
  });

  test("CA-13: l'elenco «?» ha la riga Alt+Z prima di «Mostra questo elenco», anche senza toast", async ({
    page,
    baseURL,
    casa,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/oggi");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(toast(page)).toHaveCount(0);
    const dialog = page.getByRole("dialog", {
      name: "Scorciatoie da tastiera",
    });
    await expect(async () => {
      await page.keyboard.press("?");
      await expect(dialog).toBeVisible({ timeout: 1000 });
    }).toPass();
    const rows = await dialog.getByRole("listitem").allInnerTexts();
    const flat = rows.map((row) => row.replace(/\s+/g, " ").trim());
    const added = flat.indexOf("Alt+Z Vai al messaggio in basso");
    expect(added).toBeGreaterThanOrEqual(0);
    expect(flat[added + 1]).toBe("? Mostra questo elenco");
  });
});

test.describe("Toast · durate (CA-14)", () => {
  test("CA-14: la durata predefinita resta 5 secondi", async ({ page }) => {
    await openGallery(page);
    await show(page, "toast-mostra");
    await page.clock.runFor(4900);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-14: l'impegno salvato resta 6 secondi", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await pauseClock(page);
    await save(page).click();
    await expect(toastOf(page)).toContainText("Aggiunto");
    await page.clock.runFor(5900);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-14: la spesa resta 10 secondi", async ({ page, baseURL, casa }) => {
    await casa.shopping("Marco", ["Latte"]);
    const marco = casa.users["Marco"]!;
    const taken = await marco.client
      .from("shopping_items")
      .update({ checked_at: new Date().toISOString() })
      .eq("household_id", casa.householdId);
    expect(taken.error).toBeNull();
    await page.clock.install();
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/spesa");
    await waitSpesaReady(page);
    await svuotaButton(page).click();
    await expect(svuotaSheet(page)).toBeVisible();
    // Stopped before the confirmation: the toast starts with the clock still.
    // The sheet then leaves only as `runFor` moves the time.
    await pauseClock(page);
    await svuotaSheet(page).getByTestId("sheet-azione-piede").click();
    await expect(undo(page)).toBeVisible();
    await page.clock.runFor(9900);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-14: il mouse sopra ferma ancora il conto, e uscendo restano almeno 3 secondi", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra");
    await page.clock.runFor(4000);
    await toast(page).hover();
    await page.clock.runFor(30_000);
    await expect(toast(page)).toBeVisible();
    await page.mouse.move(0, 0);
    await page.clock.runFor(2900);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-14: uscito il mouse con il fuoco ancora dentro, il conto resta fermo", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra");
    await toast(page).hover();
    await undo(page).focus();
    await page.mouse.move(0, 0);
    await page.clock.runFor(30_000);
    await expect(toast(page)).toBeVisible();
  });
});

test.describe("Toast · accessibilità e galleria", () => {
  for (const scheme of ["light", "dark"] as const) {
    for (const size of [
      { width: 390, height: 844 },
      { width: 1280, height: 800 },
    ]) {
      test(`CA-15: axe e anello color latte con il fuoco su «Annulla», ${scheme} a ${size.width} px`, async ({
        page,
      }) => {
        await page.setViewportSize(size);
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        await openGallery(page, { stopped: false });
        // A real key first, so that the ring is the keyboard one
        await page.keyboard.press("Shift");
        await show(page, "toast-mostra-tastiera");
        await page.keyboard.press("Alt+z");
        await expect(undo(page)).toBeFocused();
        await waitForAnimationsToEnd(page);
        const ring = await undo(page).evaluate((node) => {
          const probe = document.createElement("span");
          probe.style.color = "var(--color-latte)";
          document.body.appendChild(probe);
          const latte = getComputedStyle(probe).color;
          probe.remove();
          const style = getComputedStyle(node);
          return {
            latte,
            color: style.outlineColor,
            style: style.outlineStyle,
          };
        });
        expect(ring.style).not.toBe("none");
        expect(ring.color).toBe(ring.latte);
        const results = await new AxeBuilder({ page })
          .include(".zona-toast")
          .analyze();
        expect(
          results.violations
            .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
            .map((v) => v.id),
        ).toEqual([]);
      });
    }
  }

  test("CA-17: la galleria ha lo scenario «toast · tastiera» e Alt+Z arriva su «Annulla»", async ({
    page,
  }) => {
    await openGallery(page, { stopped: false });
    await expect(
      page.getByText("toast · tastiera", { exact: true }),
    ).toBeVisible();
    await page.getByTestId("toast-mostra-tastiera").click();
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await expect(toast(page)).toContainText(KEYBOARD_TEXT);
  });
});

test.describe("«Tolto.» dopo «Annulla» con la rete (#1202)", () => {
  test("«Annulla» dopo «Aggiunto.» toglie l'impegno e mostra «Tolto.» per 3 secondi, senza azione né icona", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saveEvent(page, baseURL, casa, "Dentista");
    await pauseClock(page);
    await undo(page).dispatchEvent("click");
    await expect(region(page)).toHaveText("Tolto.");
    await expect(toast(page).getByRole("button")).toHaveCount(0);
    await expect(toast(page).locator("svg")).toHaveCount(0);
    expect(await eventsOf(casa)).toHaveLength(0);
    await page.clock.runFor(2900);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("errore: se l'annullamento fallisce dice che l'impegno è rimasto, non «Tolto.»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saveEvent(page, baseURL, casa, "Dentista");
    await page.route("**/rest/v1/events*", async (route) => {
      const method = route.request().method();
      if (method === "OPTIONS") {
        return route.fulfill({ status: 204, headers: CORS });
      }
      if (method !== "DELETE") return route.continue();
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({ code: "XX000", message: "fake failure" }),
      });
    });
    await undo(page).click();
    await expect(toast(page)).toContainText(
      "Non siamo riusciti ad annullare. L'impegno è rimasto in calendario.",
    );
    await expect(region(page)).not.toContainText("Tolto.");
    expect(await eventsOf(casa)).toHaveLength(1);
  });

  test("isolamento tra Nest: «Annulla» toglie solo il mio impegno e l'altro Nest non vede il messaggio", async ({
    page,
    baseURL,
    browser,
    casa,
    bianchi,
  }) => {
    const giulia = bianchi.users["Giulia"]!;
    const starts = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const theirs = await giulia.client.rpc("create_event", {
      p_title: "Dentista",
      p_starts_at: starts.toISOString(),
      p_ends_at: new Date(starts.getTime() + 60 * 60 * 1000).toISOString(),
      p_visibility: "household",
      p_member_ids: [bianchi.members["Giulia"]!],
    });
    expect(theirs.error).toBeNull();

    const other = await browser.newContext({ baseURL });
    try {
      await bianchi.signInContext(other, baseURL, "Giulia");
      const otherPage = await other.newPage();
      await otherPage.goto("/oggi");
      await expect(otherPage.getByRole("main")).toBeVisible();

      await saveEvent(page, baseURL, casa, "Dentista");
      await expect(otherPage.locator(".zona-toast")).toBeEmpty();
      await undo(page).click();
      await expect(region(page)).toContainText("Tolto.");
      expect(await eventsOf(casa)).toHaveLength(0);
      expect(await eventsOf(bianchi)).toHaveLength(1);
      await expect(otherPage.locator(".zona-toast")).toBeEmpty();
    } finally {
      await other.close();
    }
  });
});
