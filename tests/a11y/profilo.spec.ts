import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { hasTestUser, signInAs } from "../fixtures/visual-login";
import {
  baseURL,
  failWrites,
  fakeDeletion,
  openProfile,
} from "../fixtures/profilo-visuale";
import { statusMessages } from "../fixtures/status";

// PR #235 (#38): axe on every state of /profilo (normal, the three sheets, the
// two dialogs, the errors, the toast) and on /accesso?account=eliminato, plus
// the keyboard: order of the focus, visible ring, Esc and return of the focus,
// no trap, 44 px touch areas at 390 px. Only read paths and fake answers: no
// data is written.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
  acceptDownloads: true,
});

type Key = "A" | "B" | "B2";
async function signIn(page: Page, key: Key) {
  const ok =
    hasTestUser(key as "A") &&
    (await signInAs(page.context(), baseURL(), key as "A"));
  test.skip(!ok, `Utente di prova ${key} non disponibile`);
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

/** The alerts of the page (the route announcer of Next is a `role="alert"` too). */
const alerts = (page: Page) =>
  page.locator('[role="alert"]:not(#__next-route-announcer__)');

const dialog = (page: Page) => page.getByRole("alertdialog");

/** «Esci» on the phone, «Esci da questo computer» on a computer. */
const signOutRow = (page: Page) =>
  page.getByRole("button", { name: /^Esci( da questo computer)?$/ });

const freeColor = (page: Page) =>
  page.locator('[role="radio"][aria-checked="false"]:not([disabled])').first();

/** True when the 44 x 44 area centred on the element hits the element. */
async function hasTouchArea(page: Page, target: Locator) {
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;
  const handle = await target.elementHandle();
  return page.evaluate(
    ({ x, y, el }) =>
      [
        [x - 21, y],
        [x + 21, y],
        [x, y - 21],
        [x, y + 21],
      ].every(([px, py]) => {
        const hit = document.elementFromPoint(px!, py!);
        return !!hit && (el!.contains(hit) || hit.contains(el!));
      }),
    { x: cx, y: cy, el: handle },
  );
}

const focusedText = (page: Page) =>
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

test.describe("pagina (utente A)", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
  });

  test("#38: normale, un solo h1, titoli, colori e righe con il nome giusto", async ({
    page,
  }) => {
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "Modifica Nome", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Cambia Colore", exact: true }),
    ).toBeVisible();
    await expect(
      page.locator("main").getByRole("link", { name: /^Notifiche/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", {
        name: "Calendari collegati Nessuno collegato",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Esporta i miei dati", exact: true }),
    ).toBeVisible();
    // The colours are in a sheet, not on the page.
    await expect(page.getByRole("radio")).toHaveCount(0);
    await axe(page);
  });

  test("#38: foglio «Il tuo nome»: axe, fuoco nel campo, Esc, fuoco di ritorno", async ({
    page,
  }) => {
    const trigger = page.getByRole("button", {
      name: "Modifica Nome",
      exact: true,
    });
    await trigger.click();
    const sheet = page.getByRole("dialog", { name: "Il tuo nome" });
    await expect(sheet).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expect(sheet.getByRole("textbox", { name: "Nome" })).toBeFocused();
    await axe(page);
    // The error of an empty name is tied to the field.
    await sheet.getByRole("textbox", { name: "Nome" }).fill("");
    await sheet.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(sheet.getByRole("textbox", { name: "Nome" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(sheet.getByText("Scrivi il tuo nome.")).toBeVisible();
    await axe(page);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("#38: foglio «Il tuo colore»: axe, dieci colori, Esc, fuoco di ritorno", async ({
    page,
  }) => {
    const trigger = page.getByRole("button", {
      name: "Cambia Colore",
      exact: true,
    });
    await trigger.click();
    const sheet = page.getByRole("dialog", { name: "Il tuo colore" });
    await expect(sheet).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expect(sheet.getByRole("radio")).toHaveCount(10);
    await expect(
      sheet.locator('[role="radio"][disabled][aria-label$="(già usato)"]'),
    ).not.toHaveCount(0);
    await axe(page);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("#38: dialogo «Esci»: axe, fuoco su «Annulla», Esc, ritorno", async ({
    page,
  }) => {
    const trigger = signOutRow(page);
    await trigger.click();
    await expect(dialog(page)).toContainText("Uscire da FamilyNest?");
    await waitForAnimationsToEnd(page);
    await expect(
      dialog(page).getByRole("button", { name: "Annulla" }),
    ).toBeFocused();
    await axe(page);
    // The focus does not leave the dialog: three Tab presses and it is still inside.
    for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () => !!document.activeElement?.closest('[role="alertdialog"]'),
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("#38: dialogo «Esci», non riuscito: axe e avviso annunciato", async ({
    page,
  }) => {
    await page.route("**/auth/signout", (route) => route.abort("failed"));
    await signOutRow(page).click();
    await dialog(page).getByRole("button", { name: "Esci" }).click();
    await expect(dialog(page).getByRole("alert")).toContainText(
      "Non siamo riusciti a farti uscire",
    );
    await axe(page);
  });

  test("#38: dialogo «Elimina l'account» (ultimo adulto): axe e fuoco", async ({
    page,
  }) => {
    const trigger = page.getByRole("button", { name: "Elimina l'account" });
    await trigger.click();
    await expect(
      dialog(page).getByRole("button", { name: "Esci e cancella la casa" }),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expect(
      dialog(page).getByRole("button", { name: "Annulla" }),
    ).toBeFocused();
    await axe(page);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("#38: dialogo «Elimina l'account», errore: axe", async ({ page }) => {
    await fakeDeletion(page, "server");
    await page.getByRole("button", { name: "Elimina l'account" }).click();
    await dialog(page)
      .getByRole("button", { name: "Esci e cancella la casa" })
      .click();
    await expect(dialog(page).getByRole("alert")).toContainText(
      "per un problema nostro",
    );
    await axe(page);
  });

  test("#38: avvisi del colore e del nome nei fogli: axe e role=alert", async ({
    page,
  }) => {
    await failWrites(page, "household_members", "server");
    await failWrites(page, "profiles", "network");
    await page.getByRole("button", { name: "Cambia Colore" }).click();
    await waitForAnimationsToEnd(page);
    await freeColor(page).click();
    await expect(alerts(page)).toHaveCount(1);
    await axe(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.getByRole("button", { name: "Modifica Nome" }).click();
    await waitForAnimationsToEnd(page);
    await page
      .getByRole("dialog", { name: "Il tuo nome" })
      .getByRole("button", { name: "Salva", exact: true })
      .click();
    await expect(alerts(page)).toHaveCount(1);
    await axe(page);
  });

  test("#38: «Esporta i miei dati»: attesa, errore e toast", async ({
    page,
  }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/profilo/dati", async (route) => {
      await gate;
      await route.fulfill({ status: 500, json: { ok: false } });
    });
    const row = page.getByRole("button", { name: /^Esporta i miei dati/ });
    // CA-16: a repeated tap while it waits sends one single POST.
    let posts = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/profilo/dati"
      ) {
        posts += 1;
      }
    });
    await row.click();
    await expect(row).toHaveAttribute("aria-busy", "true");
    await row.dblclick();
    await row.click();
    await axe(page);
    release();
    await expect(alerts(page)).toContainText("per un problema nostro");
    expect(posts).toBe(1);
    await axe(page);
    await page.unroute("**/profilo/dati");
    const download = page.waitForEvent("download");
    await row.click();
    await download;
    await expect(statusMessages(page)).toContainText("Dati scaricati");
    await waitForAnimationsToEnd(page);
    await axe(page);
  });

  test("#38: tastiera, ordine del fuoco e anello visibile", async ({
    page,
  }, testInfo) => {
    // Order of the focus (§8 of the graphic specification): the arrow on the
    // phone, then the actions of the data, the settings, the way out. On a
    // computer the sidebar and the top bar come first.
    const expected = [
      "Modifica Nome",
      "Cambia Colore",
      "Notifiche",
      "Calendari collegati",
      "Esporta i miei dati",
      "Esci",
      "Elimina l'account",
    ];
    const seen: string[] = [];
    let ring = true;
    for (let i = 0; i < 40 && seen.at(-1) !== "Elimina l'account"; i++) {
      await page.keyboard.press("Tab");
      seen.push(await focusedText(page));
      if (!(await focusRingVisible(page))) ring = false;
    }
    expect(ring, "anello di focus visibile su ogni elemento").toBe(true);
    // The page's own stops come in this order (the frame comes before).
    const own = seen.slice(seen.indexOf("Modifica Nome"));
    expect(own.length).toBe(expected.length);
    expected.forEach((name, i) => {
      expect(own[i]!.startsWith(name), `${i}: ${own[i]}`).toBe(true);
    });
    expect(seen.some((s) => s.startsWith("Accesso"))).toBe(false);
    if (testInfo.project.name === "mobile") {
      expect(seen.indexOf("Indietro")).toBeGreaterThanOrEqual(0);
      expect(seen.indexOf("Indietro")).toBeLessThan(
        seen.indexOf("Modifica Nome"),
      );
    } else {
      expect(seen[0]).toBe("Vai al contenuto");
    }
  });

  test("#38: frecce nel foglio dei colori: saltano i colori già usati", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Cambia Colore" }).click();
    const group = page.getByRole("radiogroup", { name: "Il tuo colore" });
    await waitForAnimationsToEnd(page);
    await group.locator('[role="radio"][aria-checked="true"]').focus();
    const visited: string[] = [];
    // The arrows do not save: the sheet stays open and they go on.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("ArrowRight");
      visited.push(await focusedText(page));
    }
    expect(visited.some((n) => n.includes("(già usato)"))).toBe(false);
    await expect(group).toBeVisible();
  });

  test("#38: aree di tocco di almeno 44 px (390)", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "solo mobile");
    const targets: Locator[] = [
      page.getByRole("link", { name: "Indietro" }),
      page.getByRole("button", { name: "Modifica Nome", exact: true }),
      page.getByRole("button", { name: "Cambia Colore", exact: true }),
      page.locator("main").getByRole("link", { name: /^Notifiche/ }),
      page.getByRole("link", { name: /^Calendari collegati/ }),
      page.getByRole("button", { name: /^Esporta i miei dati/ }),
      signOutRow(page),
      page.getByRole("button", { name: "Elimina l'account" }),
    ];
    for (const target of targets) {
      const box = await target.boundingBox();
      expect(box, String(target)).not.toBeNull();
      const wide = box!.width >= 44 && box!.height >= 44;
      expect(wide || (await hasTouchArea(page, target)), String(target)).toBe(
        true,
      );
    }
    // The colours of the sheet and the buttons of the dialogs.
    await page.getByRole("button", { name: "Cambia Colore" }).click();
    await waitForAnimationsToEnd(page);
    const circles = page.getByRole("radiogroup", { name: "Il tuo colore" });
    expect(
      await hasTouchArea(page, circles.locator('[role="radio"]').first()),
    ).toBe(true);
    expect(
      await hasTouchArea(page, circles.locator('[role="radio"]').last()),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await signOutRow(page).click();
    await waitForAnimationsToEnd(page);
    for (const name of ["Esci", "Annulla"]) {
      const box = await dialog(page)
        .getByRole("button", { name })
        .boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe("dialogo dell'altro adulto (utente B e B2)", () => {
  for (const key of ["B", "B2"] as const) {
    test(`#38: «Elimina l'account», resta un altro adulto (${key}): axe`, async ({
      page,
    }) => {
      await signIn(page, key);
      await openProfile(page);
      await page.getByRole("button", { name: "Elimina l'account" }).click();
      await expect(dialog(page)).toContainText("resterà a");
      await expect(
        dialog(page).getByRole("button", { name: "Elimina l'account" }),
      ).toBeVisible();
      await waitForAnimationsToEnd(page);
      await axe(page);
    });
  }
});

test.describe("accesso dopo l'eliminazione", () => {
  test("#38: avviso su /accesso?account=eliminato: axe, role=status", async ({
    page,
  }) => {
    await page.goto("/accesso?account=eliminato");
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await expect(statusMessages(page)).toContainText(
      "Il tuo account è stato eliminato.",
    );
    await axe(page);
  });
});
