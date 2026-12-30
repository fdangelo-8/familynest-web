import type { Page } from "@playwright/test";
import { openEvent } from "../fixtures/aggiungi";
import { save, title } from "../fixtures/aggiungi-impegno";
import {
  addDays,
  column,
  expect,
  isMobileProject,
  pauseClock,
  romeInstant,
  setClock,
  test,
  weekdayIndex,
  type CasaNest,
  type Day,
} from "../fixtures/casa";
import { mountComponents } from "../fixtures/component-harness";
import { userWithNest } from "../fixtures/impostazioni";
import { waitHydrated } from "../fixtures/impostazioni-ca";
import { openProfile, signOutButton, signOutDialog } from "../fixtures/profilo";
import { svuotaButton, svuotaSheet, waitSpesaReady } from "../fixtures/spesa";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// «Messaggi in basso più lunghi» (#1209): the switch of Impostazioni › Aspetto
// and the duration of the toasts. The criteria are those of the issue; the
// default durations (CA-9) are also covered by toast-accessibilita-1202. axe
// (CA-20) is in tests/a11y/impostazioni.spec.ts.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/impostazioni/aspetto";
const KEY = "toast-length";
const NAME = "Messaggi in basso più lunghi";

const toast = (page: Page) => page.getByTestId("toast");
const undo = (page: Page) =>
  toast(page).getByRole("button", { name: "Annulla", exact: true });
const longSwitch = (page: Page) =>
  page.getByRole("switch", { name: NAME, exact: true });
const stored = (page: Page) =>
  page.evaluate((key) => window.localStorage.getItem(key), KEY);

function needsThrowaway() {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
}

async function openLook(page: Page) {
  await page.goto(PATH);
  await expect(
    page.getByRole("heading", { level: 1, name: "Aspetto", exact: true }),
  ).toBeVisible();
  await waitHydrated(longSwitch(page));
}

/** The long choice saved on this browser before the first page. */
async function keepLong(page: Page, value = "long") {
  await page.addInitScript(
    ([key, saved]) => window.localStorage.setItem(key!, saved!),
    [KEY, value] as const,
  );
}

/** The gallery, with the clock stopped: only `runFor` moves time. */
async function openGallery(page: Page) {
  await page.clock.install();
  await page.goto("/design-system");
  await waitHydrated(page.getByTestId("toast-mostra"));
  await pauseClock(page);
}

/** Shows a toast of the gallery without moving the mouse or the focus. */
async function show(page: Page, testId: string) {
  await page.getByTestId(testId).dispatchEvent("click");
  await expect(toast(page)).toBeVisible();
}

/** There after `before` ms, gone 200 ms later. */
async function lasts(page: Page, before: number) {
  await page.clock.runFor(before);
  await expect(toast(page)).toBeVisible();
  await page.clock.runFor(200);
  await expect(toast(page)).toHaveCount(0);
}

async function setVisibility(page: Page, state: "hidden" | "visible") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => value,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

test.describe("l'interruttore", () => {
  test("CA-1, CA-2: la sezione, l'interruttore spento e la sua descrizione", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await openLook(page);
      await expect(
        page.getByRole("heading", {
          level: 2,
          name: "Messaggi in basso",
          exact: true,
        }),
      ).toBeVisible();
      // After the note of the movement: title, then the switch under it
      await expect(
        page.getByRole("main").filter({ visible: true }),
      ).toContainText(
        /Con il movimento ridotto[\s\S]*Messaggi in basso[\s\S]*Messaggi in basso più lunghi/,
      );
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "false");
      await expect(longSwitch(page)).toHaveAccessibleDescription(
        `Restano un minuto invece di pochi secondi. Vale su questo ${isMobileProject() ? "telefono" : "computer"}.`,
      );
    } finally {
      await user.remove();
    }
  });

  test("CA-3, CA-4, CA-5, CA-6: si salva sul dispositivo, senza richieste, anche da tastiera e in un'altra scheda", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      const read = async () =>
        (
          await user.client
            .from("profiles")
            .select("appearance, updated_at")
            .eq("id", user.id)
            .single()
        ).data;
      await openLook(page);
      const before = await read();
      const other = await page.context().newPage();
      await openLook(other);
      await page.waitForLoadState("networkidle");

      const sent: string[] = [];
      page.on("request", (request) => {
        const supabase = request
          .url()
          .startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL!);
        if (supabase || request.method() === "POST") sent.push(request.url());
      });
      await longSwitch(page).click();
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "true");
      expect(await stored(page)).toBe("long");
      await expect(longSwitch(other)).toHaveAttribute("aria-checked", "true");
      await expect(toast(page)).toHaveCount(0);
      expect(sent).toEqual([]);
      expect(await read()).toEqual(before);

      await page.reload();
      await waitHydrated(longSwitch(page));
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "true");
      await longSwitch(page).click();
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "false");
      expect(await stored(page)).toBeNull();

      await longSwitch(page).focus();
      await page.keyboard.press("Space");
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "true");
      await page.keyboard.press("Enter");
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "false");
    } finally {
      await user.remove();
    }
  });

  test("CA-7: un valore sconosciuto vale spento e il toast ha la durata di oggi", async ({
    page,
  }) => {
    needsThrowaway();
    await keepLong(page, "boh");
    const user = await userWithNest(page);
    try {
      await openLook(page);
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "false");
    } finally {
      await user.remove();
    }
    await openGallery(page);
    await show(page, "toast-mostra");
    await lasts(page, 4900);
  });

  test("CA-8: con la memoria bloccata la scelta vale finché la pagina resta aperta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", {
      title: "Pagare la mensa",
      assignee: "Marco",
    });
    await page.addInitScript((key) => {
      const proto = Storage.prototype;
      for (const method of ["getItem", "setItem", "removeItem"] as const) {
        const real = proto[method] as (...args: string[]) => unknown;
        Object.defineProperty(proto, method, {
          value: function (this: Storage, ...args: string[]) {
            if (args[0] === key) throw new Error("blocked");
            return real.apply(this, args);
          },
        });
      }
    }, KEY);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await casa.signIn(page, baseURL, "Marco");
    await openLook(page);
    await longSwitch(page).click();
    await expect(longSwitch(page)).toHaveAttribute("aria-checked", "true");
    await expect(
      page.getByRole("main").getByRole("alert").filter({ hasText: /\S/ }),
    ).toHaveCount(0);

    // A navigation without a reload: what is kept in memory is still there.
    await page.evaluate(() =>
      (
        window as unknown as { next: { router: { push(href: string): void } } }
      ).next.router.push("/casa/da-fare"),
    );
    const tick = page
      .getByRole("checkbox", { name: "Segna come fatto: Pagare la mensa" })
      .first();
    await expect(tick).toBeVisible({ timeout: 20_000 });
    await page.clock.install();
    await pauseClock(page);
    await tick.click();
    await expect(toast(page)).toBeVisible();
    await page.mouse.move(0, 0);
    await lasts(page, 59_900);
    expect(errors).toEqual([]);

    await page.clock.resume();
    await openLook(page);
    await expect(longSwitch(page)).toHaveAttribute("aria-checked", "false");
  });

  test("CA-18, CA-19: la scelta è del dispositivo, non dell'account né di altri Nest", async ({
    page,
    baseURL,
    browser,
  }) => {
    needsThrowaway();
    const first = await userWithNest(page);
    let second: Awaited<ReturnType<typeof userWithNest>> | undefined;
    const fresh = await browser.newContext({
      baseURL,
      locale: "it-IT",
      timezoneId: "Europe/Rome",
    });
    try {
      await openLook(page);
      await longSwitch(page).click();
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "true");

      // Out with «Esci», which clears the data of the person from the browser.
      await openProfile(page);
      await signOutButton(page).click();
      await signOutDialog(page)
        .getByRole("button", { name: "Esci", exact: true })
        .click();
      await expect(page).toHaveURL(/\/accesso/);
      expect(await stored(page)).toBe("long");
      second = await userWithNest(page);
      await openLook(page);
      await expect(longSwitch(page)).toHaveAttribute("aria-checked", "true");

      const other = await fresh.newPage();
      for (const user of [first, second]) {
        await fresh.clearCookies();
        await user.signInContext(fresh, baseURL as string);
        await openLook(other);
        await expect(longSwitch(other)).toHaveAttribute(
          "aria-checked",
          "false",
        );
        await other.goto("about:blank");
      }
    } finally {
      await fresh.close();
      await second?.remove();
      await first.remove();
    }
  });
});

test.describe("durate", () => {
  test("CA-9: spento, il toast di 6 secondi resta 6 secondi", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    await lasts(page, 5900);
  });

  for (const [ca, testId] of [
    ["CA-10: di 6 secondi con «Annulla»", "toast-mostra-tastiera"],
    ["CA-11: senza durata", "toast-mostra"],
  ] as const) {
    test(`${ca}, acceso resta un minuto`, async ({ page }) => {
      await keepLong(page);
      await openGallery(page);
      await show(page, testId);
      await page.clock.runFor(59_900);
      await expect(toast(page)).toBeVisible();
      // Both toasts of the gallery have «Annulla», kept until the end
      await expect(undo(page)).toBeVisible();
      await page.clock.runFor(200);
      await expect(toast(page)).toHaveCount(0);
    });
  }

  test("CA-13: mouse, fuoco e scheda nascosta fermano il conto di un minuto", async ({
    page,
  }) => {
    await keepLong(page);
    await openGallery(page);
    const holds: [string, () => Promise<void>, () => Promise<void>][] = [
      [
        "mouse",
        () => toast(page).hover(),
        () => page.mouse.move(0, 0).then(() => undefined),
      ],
      [
        "fuoco",
        () => page.keyboard.press("Alt+z"),
        () => page.keyboard.press("Escape"),
      ],
      [
        "scheda",
        () => setVisibility(page, "hidden"),
        () => setVisibility(page, "visible"),
      ],
    ];
    for (const [reason, stop, go] of holds) {
      await show(page, "toast-mostra-tastiera");
      await page.clock.runFor(50_000);
      await stop();
      await page.clock.runFor(120_000);
      await expect(toast(page), reason).toBeVisible();
      await go();
      await lasts(page, 9900);
    }
  });

  test("CA-14: con un secondo rimasto ne restano almeno 3", async ({
    page,
  }) => {
    await keepLong(page);
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    await page.clock.runFor(59_000);
    await page.keyboard.press("Alt+z");
    await expect(undo(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await lasts(page, 2900);
  });

  test("CA-15: un toast nuovo sostituisce il vecchio e dura un minuto", async ({
    page,
  }) => {
    await keepLong(page);
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    await page.clock.runFor(10_000);
    await page.getByTestId("toast-mostra-altro").dispatchEvent("click");
    await expect(toast(page)).toHaveCount(1);
    await expect(toast(page)).toContainText("Link copiato");
    await lasts(page, 59_900);
  });

  test("CA-16: il toast già visibile non cambia, vale dal successivo", async ({
    page,
  }) => {
    await openGallery(page);
    await show(page, "toast-mostra-tastiera");
    const other = await page.context().newPage();
    await other.goto("/design-system");
    await other.evaluate(
      (key) => window.localStorage.setItem(key, "long"),
      KEY,
    );
    await other.close();
    await lasts(page, 5900);
    await show(page, "toast-mostra-tastiera");
    await lasts(page, 59_900);
  });
});

// The gallery has no toast that counts its `onClose`, nor toasts of 3 and 10
// seconds: the harness mounts the real `ToastProvider` with them.
test.describe("onClose e durate chieste dalla pagina", () => {
  /** The labels written by the `onClose` of the toasts, in order. */
  const closed = (page: Page) => page.evaluate(() => window.__ctl.calls);

  async function openHarness(page: Page) {
    await page.clock.install();
    await mountComponents(page, "toast");
    await pauseClock(page);
  }

  test("CA-15: il toast sostituito chiama onClose una sola volta, il nuovo dura un minuto", async ({
    page,
  }) => {
    await keepLong(page);
    await openHarness(page);
    await show(page, "toast-primo");
    await page.clock.runFor(10_000);
    expect(await closed(page)).toEqual([]);

    await show(page, "toast-secondo");
    await expect(toast(page)).toHaveCount(1);
    await expect(toast(page)).toContainText("Messaggio secondo");
    expect(await closed(page)).toEqual(["chiuso primo"]);

    // Past the minute of the first one: its countdown closes nothing more
    await page.clock.runFor(59_900);
    await expect(toast(page)).toBeVisible();
    expect(await closed(page)).toEqual(["chiuso primo"]);
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
    expect(await closed(page)).toEqual(["chiuso primo", "chiuso secondo"]);
  });

  for (const [name, asked] of [
    ["di 3 secondi", 3000],
    ["di 10 secondi", 10_000],
  ] as const) {
    for (const long of [false, true]) {
      const duration = long ? 60_000 : asked;
      test(`CA-${long ? 11 : 9}: il toast ${name}, ${long ? "acceso" : "spento"}, dura ${duration / 1000} secondi e chiama onClose una volta`, async ({
        page,
      }) => {
        if (long) await keepLong(page);
        await openHarness(page);
        await show(page, `toast-${name}`);
        await page.clock.runFor(duration - 100);
        await expect(toast(page)).toBeVisible();
        expect(await closed(page)).toEqual([]);
        await page.clock.runFor(200);
        await expect(toast(page)).toHaveCount(0);
        expect(await closed(page)).toEqual([`chiuso ${name}`]);
      });
    }
  }
});

/** The most recent Wednesday (not in the future) at 10:00 in Rome. */
function lastWednesday(now: Date = new Date()): Day {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
  }).format(now);
  let back = (weekdayIndex(today) - 3 + 7) % 7;
  if (back === 0 && now < romeInstant(today, 10, 0)) back = 7;
  return addDays(today, -back);
}

test.describe("pagine vere", () => {
  const MENSA = "Pagare la mensa";
  const IDRAULICO = "Chiamare l'idraulico";

  async function openTodos(
    page: Page,
    baseURL: string | undefined,
    casa: CasaNest,
  ) {
    await casa.todo("Marco", { title: MENSA, assignee: "Marco" });
    await casa.todo("Marco", { title: IDRAULICO, assignee: "Marco" });
    await keepLong(page);
    await setClock(page, romeInstant(lastWednesday(), 10, 0));
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/da-fare");
    await expect(tick(page, MENSA)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await pauseClock(page);
  }
  const tick = (page: Page, title: string) =>
    page.getByRole("checkbox", { name: `Segna come fatto: ${title}` }).first();
  const done = (page: Page) =>
    column(page, "Da fare")
      .locator("section.gruppo-righe")
      .filter({
        has: page.locator("h3", { hasText: "Fatte questa settimana" }),
      });

  test("CA-12: in «Da fare» «Annulla» c'è ancora a 59 secondi e rimette la cosa da fare", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Criterio a 390 px");
    await openTodos(page, baseURL, casa);
    await tick(page, MENSA).click();
    await expect(undo(page)).toBeVisible();
    await page.mouse.move(0, 0);
    await page.clock.runFor(59_000);
    await undo(page).click();
    await expect(tick(page, MENSA)).toHaveAttribute("aria-checked", "false");
    await expect
      .poll(async () => {
        const row = (await casa.todoRows()).find((r) => r.title === MENSA);
        return row?.done_at ?? null;
      })
      .toBeNull();

    // Ticked again: the toast with «Annulla» is still there after 59,9 s
    await tick(page, MENSA).click();
    await expect(undo(page)).toBeVisible();
    await page.mouse.move(0, 0);
    await page.clock.runFor(59_900);
    await expect(undo(page)).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-11: «Tolto.» (3 secondi), dopo «Annulla» di un impegno, resta un minuto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await keepLong(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await save(page).click();
    await expect(undo(page)).toBeVisible();
    await expect(page).toHaveURL(/\/calendario\/giorno\?giorno=/);
    await pauseClock(page);
    // Without the mouse or the focus on the toast, which would stop the count
    await undo(page).dispatchEvent("click");
    await expect(toast(page)).toContainText("Tolto.");
    await lasts(page, 59_900);
  });

  test("CA-15: spuntata una seconda cosa, il primo toast si chiude e la sua riga scende", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openTodos(page, baseURL, casa);
    await tick(page, MENSA).click();
    await expect(toast(page)).toContainText(MENSA);
    await page.mouse.move(0, 0);
    await page.clock.runFor(10_000);
    await tick(page, IDRAULICO).click();
    await expect(toast(page)).toContainText(IDRAULICO);
    await expect(toast(page)).toHaveCount(1);
    await page.mouse.move(0, 0);
    await page.clock.runFor(1000);
    await expect(done(page)).toContainText(MENSA);
    await expect(done(page)).not.toContainText(IDRAULICO);
  });

  test("CA-11: la spesa (10 secondi) resta un minuto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.shopping("Marco", ["Latte"]);
    const marco = casa.users["Marco"]!;
    const taken = await marco.client
      .from("shopping_items")
      .update({ checked_at: new Date().toISOString() })
      .eq("household_id", casa.householdId);
    expect(taken.error).toBeNull();
    await keepLong(page);
    await page.clock.install();
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/spesa");
    await waitSpesaReady(page);
    await svuotaButton(page).click();
    await expect(svuotaSheet(page)).toBeVisible();
    await pauseClock(page);
    await svuotaSheet(page).getByTestId("sheet-azione-piede").click();
    await expect(undo(page)).toBeVisible();
    await page.mouse.move(0, 0);
    await lasts(page, 59_900);
  });

  test("CA-11, CA-17: il toast di arrivo (4 secondi) resta un minuto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await keepLong(page);
    await page.addInitScript(() => {
      window.sessionStorage.setItem(
        "familynest.arrival-toast",
        "password-saved",
      );
    });
    await page.clock.install();
    // When the toast appeared, on the clock of the page: what it has already
    // lived before the clock stops is not counted twice.
    await page.addInitScript(() => {
      const watcher = new MutationObserver(() => {
        if (!document.querySelector('[data-testid="toast"]')) return;
        (window as unknown as { __shownAt: number }).__shownAt = Date.now();
        watcher.disconnect();
      });
      watcher.observe(document, { childList: true, subtree: true });
    });
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/oggi");
    await expect(toast(page)).toBeVisible({ timeout: 20_000 });
    await pauseClock(page);
    const lived = await page.evaluate(
      () => Date.now() - (window as unknown as { __shownAt: number }).__shownAt,
    );
    await lasts(page, 59_900 - lived);
  });
});
