import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  openNotifiche,
  type NotificheFakeOptions,
} from "../fixtures/notifiche-visuale";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";
import { statusMessages } from "../fixtures/status";

// Notifiche (#543): axe in every state, one h1, names read by screen readers,
// keyboard order, visible focus, touch areas (mobile). The data are served by
// a fake (fixtures/notifiche-visuale.ts); sign-in and the Nest are real, so
// test user A is needed.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => n.target.join(" ")),
      })),
  ).toEqual([]);
}

/** True when the 44 x 44 px square around the centre hits the control. */
async function hasTouchArea(target: Locator, size = 44) {
  return target.evaluate((el, s) => {
    el.scrollIntoView({ block: "center" });
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const half = s / 2 - 1;
    const points = [
      [cx - half, cy - half],
      [cx + half, cy - half],
      [cx - half, cy + half],
      [cx + half, cy + half],
      [cx, cy],
    ];
    return points.every(([x, y]) => {
      const hit = document.elementFromPoint(x!, y!);
      return hit !== null && (hit === el || el.contains(hit));
    });
  }, size);
}

async function hasFocusRing(target: Locator) {
  return target.evaluate((el) => {
    const cs = getComputedStyle(el);
    return (
      (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
      cs.boxShadow !== "none"
    );
  });
}

/**
 * True when the two touch areas (each control, at least 44 x 44 px around its
 * centre) do not cover each other.
 */
async function touchAreasApart(a: Locator, b: Locator, size = 44) {
  const boxes = await Promise.all(
    [a, b].map(async (target) => {
      const box = (await target.boundingBox())!;
      const width = Math.max(box.width, size);
      const height = Math.max(box.height, size);
      return {
        left: box.x + box.width / 2 - width / 2,
        right: box.x + box.width / 2 + width / 2,
        top: box.y + box.height / 2 - height / 2,
        bottom: box.y + box.height / 2 + height / 2,
      };
    }),
  );
  const [one, two] = boxes as [(typeof boxes)[number], (typeof boxes)[number]];
  return (
    one.right <= two.left + 0.5 ||
    two.right <= one.left + 0.5 ||
    one.bottom <= two.top + 0.5 ||
    two.bottom <= one.top + 0.5
  );
}

const rows = (page: Page) => page.getByTestId("notifica");
const todoRow = (page: Page) =>
  rows(page).filter({ hasText: "Firmare autorizzazione gita" });

const STATES: Array<{
  name: string;
  options: NotificheFakeOptions;
  ready: boolean;
  wait: (page: Page) => Promise<void>;
}> = [
  {
    name: "normale",
    options: {},
    ready: true,
    wait: async (page) => {
      await expect(
        page.getByRole("region", { name: "Da stamattina, in casa" }),
      ).toBeVisible();
    },
  },
  {
    name: "vuoto",
    options: { scenario: "vuoto", summary: "off" },
    ready: true,
    wait: async () => {},
  },
  {
    name: "caricamento",
    options: { list: "slow" },
    ready: false,
    wait: async (page) => {
      await expect(page.locator('[aria-busy="true"]').first()).toContainText(
        "Caricamento in corso",
      );
    },
  },
  {
    name: "errore di pagina",
    options: { list: "error" },
    ready: false,
    wait: async (page) => {
      await expect(
        page.getByRole("heading", { name: "Questa pagina non si è caricata" }),
      ).toBeVisible();
    },
  },
  {
    name: "errore del solo riepilogo",
    options: { summary: "error" },
    ready: true,
    wait: async (page) => {
      await expect(page.locator(".avviso[role=alert]")).toContainText(
        "Non riusciamo a caricare il riepilogo di oggi",
      );
    },
  },
  {
    name: "compleanni",
    options: { scenario: "compleanni", summary: "off" },
    ready: true,
    wait: async (page) => {
      await expect(page.getByRole("button", { name: "Dopo" })).toBeVisible();
    },
  },
];

for (const state of STATES) {
  test(`axe: ${state.name}`, async ({ page }) => {
    await openNotifiche(page, state.options, state.ready);
    await state.wait(page);
    await expectNoViolations(page);
  });
}

// The dark theme has its own contrasts: the same states, plus the full page of
// the design («tavola»: summary, expired deadline, unread rows).
test.describe("tema scuro", () => {
  test.use({ colorScheme: "dark" });
  for (const state of STATES) {
    test(`axe al buio: ${state.name}`, async ({ page }) => {
      await openNotifiche(page, state.options, state.ready);
      await state.wait(page);
      await expectNoViolations(page);
    });
  }
});

for (const scheme of ["light", "dark"] as const) {
  test(`axe: come la tavola (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openNotifiche(page, { scenario: "tavola" });
    await expectNoViolations(page);
  });
}

test("axe: offline", async ({ page, context }) => {
  await openNotifiche(page);
  await context.setOffline(true);
  await expect(page.getByTestId("avviso-offline")).toBeVisible();
  await expectNoViolations(page);
});

test("axe: «Fatto» con toast", async ({ page }) => {
  await openNotifiche(page);
  await page.getByRole("button", { name: "Fatto" }).click();
  await expect(
    statusMessages(page).filter({ hasText: "Fatto:" }),
  ).toBeVisible();
  await expectNoViolations(page);
});

test("axe: «Fatto», ma il da fare non c'è più", async ({ page }) => {
  await openNotifiche(page, { todo: "gone" });
  await page.getByRole("button", { name: "Fatto" }).click();
  await expect(page.locator(".avviso[role=alert]")).toContainText(
    "Questa cosa da fare non c'è più",
  );
  await expectNoViolations(page);
});

test("un solo h1, i titoli di sezione col numero e il riepilogo col suo nome", async ({
  page,
}) => {
  await openNotifiche(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Notifiche" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("heading", { level: 2, name: "Tocca a te, 2 cose" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "In casa, 1 da leggere" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Da stamattina, in casa" }),
  ).toBeVisible();
});

test("i bottoni delle righe sono descritti dal titolo e dalla riga sotto", async ({
  page,
}) => {
  await openNotifiche(page);
  const row = todoRow(page);
  const done = row.getByRole("button", { name: "Fatto" });
  const open = row.getByRole("link", { name: "Apri" });
  await expect(open).toHaveAttribute("href", "/casa/da-fare");
  for (const control of [done, open]) {
    await expect(control).toHaveAccessibleDescription(
      /Firmare autorizzazione gita Da Laura, entro venerdì/,
    );
  }
});

test("la testata del telefono ha «Indietro» e «Impostazioni delle notifiche»", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "solo telefono");
  await openNotifiche(page);
  await expect(
    page.getByRole("link", { name: "Impostazioni delle notifiche" }),
  ).toHaveAttribute("href", "/impostazioni/notifiche");
  await expect(page.getByRole("link", { name: "Indietro" })).toBeVisible();
});

test("ordine del fuoco da tastiera (specifica §6), senza trappole", async ({
  page,
}, testInfo) => {
  await openNotifiche(page, { repeats: true });
  const mobile = testInfo.project.name === "mobile";
  const summaryLinks = page.locator("a.riepilogo-casa__riga");
  await expect(summaryLinks).toHaveCount(2);
  const deadlineRow = rows(page).filter({ hasText: "Rinnovo carta" });
  const order = [
    ...(mobile
      ? [
          page.getByRole("link", { name: "Indietro" }),
          page.getByRole("link", { name: "Impostazioni delle notifiche" }),
        ]
      : []),
    summaryLinks.nth(0),
    summaryLinks.nth(1),
    // Each row of «Tocca a te»: the main button, then the link.
    todoRow(page).getByRole("button", { name: "Fatto" }),
    todoRow(page).getByRole("link", { name: "Apri" }),
    deadlineRow.getByRole("button", { name: "Fatta" }),
    deadlineRow.getByRole("link", { name: "Sposta la data" }),
    page.locator("a.notifica"),
    ...(mobile
      ? []
      : [
          page
            .getByRole("main")
            .getByRole("link", { name: "Impostazioni", exact: true }),
          page.getByRole("button", { name: "Segna tutte come lette" }),
        ]),
  ];

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Vai al contenuto" }),
  ).toBeFocused();
  await order[0]!.focus();
  for (const [index, target] of order.entries()) {
    if (index > 0) await page.keyboard.press("Tab");
    await expect(target, `passo ${index + 1}`).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(order[order.length - 1]!).not.toBeFocused();
});

test("«Dopo» offline resta raggiungibile ma non attivo", async ({
  page,
  context,
}) => {
  await openNotifiche(page, { scenario: "compleanni", summary: "off" });
  await context.setOffline(true);
  await expect(page.getByTestId("avviso-offline")).toBeVisible();
  const after = page.getByRole("button", { name: "Dopo" });
  await expect(after).toBeVisible();
  await expect(after).toHaveAttribute("aria-disabled", "true");
  await after.focus();
  await expect(after).toBeFocused();
});

test("axe: «Segna tutte» (desktop)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sul telefono non c'è");
  await openNotifiche(page);
  await page.getByRole("button", { name: "Segna tutte come lette" }).click();
  await expect(page.locator(".notifica__punto")).toHaveCount(0);
  await expectNoViolations(page);
});

test("axe: «Segna tutte» non riuscito (desktop)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sul telefono non c'è");
  const fake = await openNotifiche(page);
  fake.failMarking();
  await page.getByRole("button", { name: "Segna tutte come lette" }).click();
  await expect(page.locator(".avviso[role=alert]")).toContainText(
    "Non siamo riusciti a segnare le notifiche come lette",
  );
  await expectNoViolations(page);
});

test("il fuoco è visibile su riepilogo, azioni e righe di «In casa»", async ({
  page,
}) => {
  await openNotifiche(page);
  for (const target of [
    page.locator("a.riepilogo-casa__riga").first(),
    todoRow(page).getByRole("button", { name: "Fatto" }),
    todoRow(page).getByRole("link", { name: "Apri" }),
    page.locator("a.notifica").first(),
  ]) {
    await target.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    expect(await hasFocusRing(target)).toBe(true);
  }
});

test("offline: «Fatto» resta raggiungibile ma non attivo", async ({
  page,
  context,
}, testInfo) => {
  await openNotifiche(page);
  await context.setOffline(true);
  await expect(page.getByTestId("avviso-offline")).toBeVisible();
  const done = page.getByRole("button", { name: "Fatto" });
  await expect(done).toHaveAttribute("aria-disabled", "true");
  await done.focus();
  await expect(done).toBeFocused();
  if (testInfo.project.name === "desktop") {
    await expect(
      page.getByRole("button", { name: "Segna tutte come lette" }),
    ).toHaveAttribute("aria-disabled", "true");
  }
});

test("aree di tocco di almeno 44 px (mobile)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "area di tocco: mobile");
  await openNotifiche(page);
  const row = todoRow(page);
  for (const control of [
    row.getByRole("button", { name: "Fatto" }),
    row.getByRole("link", { name: "Apri" }),
    page.getByRole("link", { name: "Impostazioni delle notifiche" }),
    page.getByRole("link", { name: "Indietro" }),
    page.locator("a.riepilogo-casa__riga").first(),
  ]) {
    expect(await hasTouchArea(control, 44)).toBe(true);
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

// --- birthdays (#715) -------------------------------------------------------

const BIRTHDAYS: NotificheFakeOptions = {
  scenario: "compleanni",
  summary: "off",
};

test("«Prepara la lista» e «Dopo» descrivono la riga; dopo «Dopo» il fuoco va su «Prepara la lista»", async ({
  page,
}) => {
  await openNotifiche(page, BIRTHDAYS);
  const row = rows(page).first();
  const prepare = row.getByRole("link", { name: "Prepara la lista" });
  const after = row.getByRole("button", { name: "Dopo" });
  await expect(prepare).toHaveAttribute("href", /\/lista-desideri$/);
  for (const control of [prepare, after]) {
    await expect(control).toHaveAccessibleDescription(/Compleanno di Sofia/);
  }
  await after.focus();
  await page.keyboard.press("Enter");
  await expect(prepare).toBeFocused();
  await expect(after).toHaveCount(0);
});

test("aree di tocco di «Prepara la lista» e «Dopo», «Fatta» e «Sposta la data» (mobile), senza sovrapposizioni", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "area di tocco: mobile");
  const apartAndTouchable = async (a: Locator, b: Locator) => {
    expect(await hasTouchArea(a, 44)).toBe(true);
    expect(await hasTouchArea(b, 44)).toBe(true);
    expect(await touchAreasApart(a, b)).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  };
  await openNotifiche(page, BIRTHDAYS);
  const row = rows(page).first();
  await apartAndTouchable(
    row.getByRole("link", { name: "Prepara la lista" }),
    row.getByRole("button", { name: "Dopo" }),
  );

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await openNotifiche(page, { repeats: true });
  const deadline = rows(page).filter({ hasText: "Rinnovo carta" });
  await apartAndTouchable(
    deadline.getByRole("button", { name: "Fatta" }),
    deadline.getByRole("link", { name: "Sposta la data" }),
  );
});

test("axe: «Dopo» in corso e riuscito", async ({ page }) => {
  const fake = await openNotifiche(page, { ...BIRTHDAYS, snooze: "slow" });
  const after = page.getByRole("button", { name: "Dopo" });
  await after.click();
  await expect(after).toHaveAttribute("aria-busy", "true");
  await expectNoViolations(page);
  fake.release();
  await expect(
    statusMessages(page).filter({ hasText: "Te lo ricordiamo" }),
  ).toBeVisible();
  await expectNoViolations(page);
});

test("axe: «Dopo» con errore di rete", async ({ page }) => {
  await openNotifiche(page, { ...BIRTHDAYS, snooze: "network" });
  await page.getByRole("button", { name: "Dopo" }).click();
  await expect(page.locator(".avviso[role=alert]")).toContainText(
    "Non siamo riusciti a rimandare l'avviso.",
  );
  await expectNoViolations(page);
});

test("axe: «Dopo» non più possibile", async ({ page }) => {
  await openNotifiche(page, { ...BIRTHDAYS, snooze: "gone" });
  await page.getByRole("button", { name: "Dopo" }).click();
  await expect(page.locator(".avviso[role=alert]")).toContainText(
    "Questo avviso non si può più rimandare.",
  );
  await expectNoViolations(page);
});

test("«Dopo» con errore di rete resta con il fuoco", async ({ page }) => {
  await openNotifiche(page, { ...BIRTHDAYS, snooze: "network" });
  const after = page.getByRole("button", { name: "Dopo" });
  await after.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".avviso[role=alert]")).toBeVisible();
  await expect(after).toBeFocused();
});
