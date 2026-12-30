import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  PASSWORD,
  RATE_LIMIT,
  admin,
  alertWith,
  newAddress,
  createPasswordUser,
  keysConfigured,
  keysSkipReason,
  mailField,
  mailpitReachable,
  mailpitSkipReason,
  mockAuth,
  nameField,
  openRecoveryLink,
  openSignUp,
  passwordField,
  statusWith,
  submitButton,
  submitMailForm,
  tickRequired,
  untilHydrated,
} from "../fixtures/accesso-password";
import { skipEntrance } from "../fixtures/entrata-accesso";
import { setInviteCookie } from "../fixtures/invito-ingresso";

// Accessibility of the pages of the sign-in with mail and password (#327,
// redrawn by #553), at 390 and 1280 px (the two projects): axe on every state,
// one visible h1, focus order and ring, announcements, touch areas of 44 px.
// Supabase is simulated; only «Nuova password» needs the real stack.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  // Entrance and waits fade in: axe must not read half-transparent colors.
  reducedMotion: "reduce",
});

// On the phone the first visit of /accesso fades in even so (#1254): no test
// here is about the entrance, it counts as already seen (#1304).
test.beforeEach(({ page }) => skipEntrance(page));

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const MAIL = "marco@esempio.test";
const PASSWORD_OK = "pw-di-prova-7931";
const TICKS = [
  "Ho letto l'informativa sulla privacy e accetto i termini d'uso",
  "Informativa",
  "Termini",
  "Ho almeno 18 anni",
  "Mandatemi le novità dell'app per mail",
];

function needSupabase() {
  test.skip(!supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL non impostato");
}

async function expectNoBlocking(page: Page) {
  await expect(page.locator("html[data-entrata]")).toHaveCount(0);
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

const expectOneH1 = (page: Page) =>
  expect(page.locator("h1:visible")).toHaveCount(1);

/** Name of the focused element (aria-label, label of a field or its text). */
function focusedName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "";
    const label =
      el.getAttribute("aria-label") ??
      (el instanceof HTMLInputElement
        ? (document.querySelector(`label[for="${el.id}"]`)?.textContent ?? "")
        : el.textContent);
    return (label ?? "").trim();
  });
}

function focusRingVisible(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    const s = getComputedStyle(el);
    return (
      (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
      s.boxShadow !== "none"
    );
  });
}

/** Presses Tab `count` times: the names of the stops, each with a visible ring. */
async function tabStops(page: Page, count: number) {
  const stops: string[] = [];
  for (let i = 0; i < count; i += 1) {
    await page.keyboard.press("Tab");
    const name = await focusedName(page);
    stops.push(name);
    expect(await focusRingVisible(page), `anello di focus su «${name}»`).toBe(
      true,
    );
  }
  return stops;
}

const isDesktop = (info: { project: { name: string } }) =>
  info.project.name === "desktop";

// Every link or button: if it is lower than 44 px the points (cx, cy +- 21)
// belong to it; if it is narrower, the points (cx +- 21, cy). Links inside a
// sentence are exempt (WCAG 2.5.5 «in line»): notes, the legal line and the
// links of the consents.
async function smallTouchAreas(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel = "main a[href], main button, main input:not([hidden])";
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || s.visibility === "hidden") continue;
      if (s.display === "none") continue;
      if (el.closest("p.t-nota, p.riga-legale, p.consenso__link")) continue;
      const cx = r.x + r.width / 2;
      const cy = r.y + r.height / 2;
      const hit = (x: number, y: number) => {
        const t = document.elementFromPoint(x, y);
        return !!t && el.contains(t);
      };
      let ok = true;
      if (r.height < 44) ok = ok && hit(cx, cy - 21) && hit(cx, cy + 21);
      if (r.width < 44) ok = ok && hit(cx - 21, cy) && hit(cx + 21, cy);
      if (!ok) {
        out.push(
          `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`,
        );
      }
    }
    return out;
  });
}

const checkTitle = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Conferma la tua mail" });
const sentTitle = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Guarda la posta" });
const resendRow = (page: Page) =>
  page.getByRole("button", { name: /^Manda di nuovo la mail/ });

async function reachCheckMail(page: Page) {
  await submitMailForm(
    page,
    { mode: "Registrati", email: MAIL, password: PASSWORD_OK },
    () => expect(checkTitle(page)).toBeVisible({ timeout: 3000 }),
  );
}

async function reachSent(page: Page) {
  await page.goto("/accesso/password-dimenticata");
  await untilHydrated(
    async () => {
      await mailField(page).fill(MAIL, { timeout: 2000 });
      await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
    },
    () => expect(sentTitle(page)).toBeVisible({ timeout: 3000 }),
  );
}

// ======================================================================= Entra

test.describe("/accesso · Entra", () => {
  test("stato normale: axe, un solo h1, ordine del focus, aree di tocco", async ({
    page,
  }, info) => {
    await page.goto("/accesso");
    await expectOneH1(page);
    await expectNoBlocking(page);
    if (isDesktop(info)) {
      // On the computer the field takes the focus on arrival.
      await expect(mailField(page)).toBeFocused();
      expect(await tabStops(page, 9)).toEqual([
        "Password",
        "Mostra la password",
        "Password dimenticata?",
        "Entra",
        "Continua con Apple",
        "Continua con Google",
        "Termini d'uso",
        "Informativa sulla privacy",
        "Creane uno",
      ]);
    } else {
      await expect(mailField(page)).not.toBeFocused();
      expect(await tabStops(page, 12)).toEqual([
        "La tua mail",
        "Password",
        "Mostra la password",
        "Questo telefono non è solo mio",
        "Password dimenticata?",
        "Entra",
        "Continua con Apple",
        "Continua con Google",
        "Crea un account",
        "Apri il link che ti hanno mandato",
        "Termini d'uso",
        "Informativa sulla privacy",
      ]);
      await page.reload();
      expect(await smallTouchAreas(page)).toEqual([]);
    }
  });

  test("«Mostra la password»: nome fisso e aria-pressed, il focus resta sul bottone", async ({
    page,
  }) => {
    await page.goto("/accesso");
    const toggle = page.getByRole("button", { name: "Mostra la password" });
    await untilHydrated(
      () => toggle.click({ timeout: 2000 }),
      () => expect(toggle).toHaveAttribute("aria-pressed", "true"),
    );
    await expect(toggle).toBeFocused();
    await expect(passwordField(page)).toHaveAttribute("type", "text");
    await expect(toggle).toHaveAttribute("aria-controls", /.+/);
    await expectNoBlocking(page);
  });

  test("campi vuoti: axe, aria-invalid e aria-describedby, il focus va sul campo sbagliato", async ({
    page,
  }) => {
    await page.goto("/accesso");
    await untilHydrated(
      () => submitButton(page).click({ timeout: 2000, noWaitAfter: true }),
      () =>
        expect(mailField(page)).toHaveAttribute("aria-invalid", "true", {
          timeout: 1000,
        }),
    );
    const expectError = async (
      field: ReturnType<typeof mailField>,
      text: string,
    ) => {
      await expect(field).toHaveAttribute("aria-invalid", "true");
      const describedBy = await field.getAttribute("aria-describedby");
      expect(describedBy).toBeTruthy();
      await expect(
        page.locator(`[id="${describedBy!.split(" ")[0]}"]`),
      ).toContainText(text);
      await expect(field).toBeFocused();
      expect(await focusRingVisible(page)).toBe(true);
    };
    await expectError(mailField(page), "Scrivi la tua mail per entrare.");
    await expectOneH1(page);
    await expectNoBlocking(page);
    await mailField(page).fill(MAIL);
    await mailField(page).press("Enter");
    await expectError(passwordField(page), "Scrivi la password per entrare.");
    await expectNoBlocking(page);
  });

  const bad = {
    kind: "status" as const,
    status: 400,
  };
  const submit = async (page: Page, done: () => Promise<void>) => {
    await page.goto("/accesso");
    await submitMailForm(
      page,
      { mode: "Entra", email: MAIL, password: "una-password" },
      done,
    );
  };

  test("credenziali sbagliate: axe, avviso con role=alert, il focus sulla password", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/token", {
      ...bad,
      body: { code: 400, error_code: "invalid_credentials", msg: "no" },
    });
    await submit(page, () =>
      expect(alertWith(page, "Mail o password non corrispondono.")).toBeVisible(
        { timeout: 3000 },
      ),
    );
    await expect(passwordField(page)).toBeFocused();
    await expectOneH1(page);
    await expectNoBlocking(page);
  });

  test("mail non confermata: axe, «Conferma la tua mail» col focus sul titolo e il rinvio attivo", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/token", {
      ...bad,
      body: { code: 400, error_code: "email_not_confirmed", msg: "no" },
    });
    await submit(page, () =>
      expect(checkTitle(page)).toBeVisible({ timeout: 3000 }),
    );
    await expect(checkTitle(page)).toBeFocused();
    await expect(resendRow(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(
      page.getByRole("button", { name: "Cambia indirizzo" }),
    ).toBeVisible();
    await expectOneH1(page);
    await expectNoBlocking(page);
  });

  test("«Manda di nuovo la mail»: durante l'invio la riga è occupata e il fuoco resta lì", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/token", {
      ...bad,
      body: { code: 400, error_code: "email_not_confirmed", msg: "no" },
    });
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`${supabaseUrl}/auth/v1/resend*`, async (route) => {
      await held;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    });
    await submit(page, () =>
      expect(checkTitle(page)).toBeVisible({ timeout: 3000 }),
    );
    const resend = resendRow(page);
    await resend.focus();
    await page.keyboard.press("Enter");
    await expect(resend).toHaveAttribute("aria-busy", "true");
    await expect(resend).toBeFocused();
    release();
    await expect(
      page.getByText("Mail rimandata: usa quella più recente."),
    ).toBeVisible();
    await expect(resend).toBeFocused();
  });

  test("troppi tentativi: axe, avviso con role=status", async ({ page }) => {
    needSupabase();
    await mockAuth(page, "/token", RATE_LIMIT);
    await submit(page, () =>
      expect(statusWith(page, "Troppi tentativi di fila.")).toBeVisible({
        timeout: 3000,
      }),
    );
    await expectNoBlocking(page);
  });

  test("errore di rete: axe, avviso con role=alert e «Riprova»", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/token", { kind: "abort" });
    await submit(page, () =>
      expect(
        alertWith(page, "Non siamo riusciti a farti entrare."),
      ).toBeVisible({
        timeout: 3000,
      }),
    );
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expectNoBlocking(page);
  });

  test("durante l'invio: bottone occupato con aria-busy e campi in sola lettura", async ({
    page,
  }) => {
    needSupabase();
    // The request never answers: the loading state stays.
    await page.route(`${supabaseUrl}/auth/v1/token*`, () => undefined);
    await submit(page, () =>
      expect(submitButton(page)).toHaveAttribute("aria-busy", "true", {
        timeout: 3000,
      }),
    );
    await expect(submitButton(page)).toHaveText("Accesso in corso");
    await expect(mailField(page)).toHaveAttribute("readonly", "");
    await expect(passwordField(page)).toHaveAttribute("readonly", "");
    await expectNoBlocking(page);
  });
});

// ================================================================== Registrati

test.describe("/accesso/crea-account", () => {
  test("stato normale: axe, pulsante spento col motivo, ordine del focus, aree di tocco", async ({
    page,
  }, info) => {
    await openSignUp(page);
    await expectOneH1(page);
    await expectNoBlocking(page);
    await expect(submitButton(page)).toBeDisabled();
    const reason = await submitButton(page).getAttribute("aria-describedby");
    await expect(page.locator(`[id="${reason}"]`)).toHaveText(
      "Per continuare servono le prime due spunte.",
    );
    const fields = [
      "Il tuo nome",
      "La tua mail",
      "Password",
      "Mostra la password",
      ...TICKS,
    ];
    if (isDesktop(info)) {
      await nameField(page).focus();
      expect(await tabStops(page, fields.length)).toEqual([
        ...fields.slice(1),
        "Torna all'accesso",
      ]);
    } else {
      expect(await tabStops(page, fields.length + 1)).toEqual([
        "Indietro",
        ...fields,
      ]);
      await page.reload();
      expect(await smallTouchAreas(page)).toEqual([]);
    }
  });

  test("«Almeno 8 caratteri» è collegato alla password, senza regioni live", async ({
    page,
  }) => {
    await openSignUp(page);
    const field = passwordField(page);
    const hint = await field.getAttribute("aria-describedby");
    await expect(page.locator(`[id="${hint}"]`)).toHaveText(
      "Almeno 8 caratteri",
    );
    await expect(page.locator(`[id="${hint}"]`)).not.toHaveAttribute(
      "aria-live",
      /.*/,
    );
    await expectNoBlocking(page);
  });

  test("password troppo corta e troppo debole: axe, l'errore prende il posto dell'aiuto", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", {
      kind: "status",
      status: 422,
      body: { code: 422, error_code: "weak_password", msg: "weak" },
    });
    await submitMailForm(
      page,
      { mode: "Registrati", email: MAIL, password: "1234567" },
      () =>
        expect(
          page.getByText("Troppo corta: servono almeno 8 caratteri."),
        ).toBeVisible({ timeout: 1000 }),
    );
    const field = passwordField(page);
    const describedBy = (await field.getAttribute("aria-describedby")) ?? "";
    expect(describedBy.split(" ")).toHaveLength(1);
    expect(describedBy).toContain("errore");
    await expect(
      page.getByText("Almeno 8 caratteri", { exact: true }),
    ).toHaveCount(0);
    await expect(field).toBeFocused();
    await expectNoBlocking(page);
    await field.fill(PASSWORD_OK);
    await submitButton(page).click();
    await expect(
      page.getByText("Questa password è troppo facile da indovinare"),
    ).toBeVisible();
    await expectNoBlocking(page);
  });

  test("errore di rete: axe, avviso con role=alert e il focus sull'avviso", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "abort" });
    await submitMailForm(
      page,
      { mode: "Registrati", email: MAIL, password: PASSWORD_OK },
      () =>
        expect(
          alertWith(page, "Non siamo riusciti a creare l'account."),
        ).toBeVisible({ timeout: 3000 }),
    );
    await expect(
      alertWith(page, "Non siamo riusciti a creare l'account."),
    ).toBeFocused();
    await expectNoBlocking(page);
  });

  test("con le due spunte «Crea account» si accende", async ({ page }) => {
    await openSignUp(page);
    await tickRequired(page);
    await expect(submitButton(page)).toBeEnabled();
    await expect(submitButton(page)).not.toHaveAttribute(
      "aria-describedby",
      /.+/,
    );
    await expectNoBlocking(page);
  });
});

// ====================================================== Conferma la tua mail

test.describe("/accesso/crea-account · Conferma la tua mail", () => {
  test("axe, h1 con il focus, ordine del focus, attesa collegata alla riga", async ({
    page,
  }, info) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await reachCheckMail(page);
    await expectOneH1(page);
    await expect(checkTitle(page)).toBeFocused();
    await expectNoBlocking(page);
    const resend = resendRow(page);
    // Waiting, not disabled: the focus gets there and reads why.
    await expect(resend).toHaveAttribute("aria-disabled", "true");
    const noteId = await resend.getAttribute("aria-describedby");
    expect(noteId).toBeTruthy();
    await expect(page.locator(`[id="${noteId}"]`)).toContainText(
      /Puoi chiederla tra \d+ second/,
    );
    // No live region for the countdown.
    await expect(page.locator(`[id="${noteId}"][aria-live]`)).toHaveCount(0);
    const stops = await tabStops(page, isDesktop(info) ? 3 : 2);
    expect(stops[0]).toMatch(/^Manda di nuovo la mail/);
    expect(stops.slice(1)).toEqual(
      isDesktop(info)
        ? ["Cambia indirizzo", "Torna all'accesso"]
        : ["Cambia indirizzo"],
    );
    if (!isDesktop(info)) expect(await smallTouchAreas(page)).toEqual([]);
  });

  test("con il cookie d'invito: axe", async ({ page, baseURL }) => {
    needSupabase();
    await setInviteCookie(page, baseURL!, "a1".repeat(32));
    await mockAuth(page, "/signup", { kind: "ok" });
    await reachCheckMail(page);
    await expectNoBlocking(page);
  });

  test("«Manda di nuovo la mail» con troppe richieste: axe con il toast di «mail rimandata», senza avviso (CA-33)", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await mockAuth(page, "/resend", RATE_LIMIT);
    await page.clock.install({ time: new Date("2026-11-06T10:00:00Z") });
    await openSignUp(page);
    await page.clock.pauseAt(new Date("2026-11-06T10:00:05Z"));
    await reachCheckMail(page);
    await page.clock.runFor(40_000);
    await resendRow(page).click();
    // CA-33 above CA-34 (#461): the limit looks like a success, the same toast.
    await expect(
      page.getByText("Mail rimandata: usa quella più recente."),
    ).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(
      0,
    );
    // axe uses timers: the frozen clock has to run again.
    await page.clock.resume();
    await expectNoBlocking(page);
  });
});

// ======================================================= Password dimenticata

test.describe("/accesso/password-dimenticata", () => {
  test("stato normale: axe, un solo h1, ordine del focus, aree di tocco", async ({
    page,
  }, info) => {
    await page.goto("/accesso/password-dimenticata");
    await expectOneH1(page);
    await expectNoBlocking(page);
    await expect(mailField(page)).toBeFocused();
    if (isDesktop(info)) {
      expect(await tabStops(page, 2)).toEqual([
        "Mandami il link",
        "Torna all'accesso",
      ]);
    } else {
      expect(await tabStops(page, 1)).toEqual(["Mandami il link"]);
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Shift+Tab");
      expect(await focusedName(page)).toBe("Indietro");
      expect(await smallTouchAreas(page)).toEqual([]);
    }
  });

  test("mail vuota: axe, aria-invalid, il focus sul campo", async ({
    page,
  }) => {
    await page.goto("/accesso/password-dimenticata");
    await untilHydrated(
      () => submitButton(page).click({ timeout: 2000, noWaitAfter: true }),
      () =>
        expect(mailField(page)).toHaveAttribute("aria-invalid", "true", {
          timeout: 1000,
        }),
    );
    const describedBy = await mailField(page).getAttribute("aria-describedby");
    await expect(page.locator(`[id="${describedBy}"]`)).toContainText(
      "Scrivi la tua mail per ricevere il link.",
    );
    await expect(mailField(page)).toBeFocused();
    await expectNoBlocking(page);
  });

  test("errore di rete: axe, avviso con role=alert e «Riprova»", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/recover", { kind: "abort" });
    await page.goto("/accesso/password-dimenticata");
    await untilHydrated(
      async () => {
        await mailField(page).fill(MAIL, { timeout: 2000 });
        await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
      },
      () =>
        expect(
          alertWith(page, "Non siamo riusciti a mandare il link."),
        ).toBeVisible({
          timeout: 3000,
        }),
    );
    await expectNoBlocking(page);
  });

  test("«Guarda la posta»: axe, h1 con il focus, ordine del focus", async ({
    page,
  }, info) => {
    needSupabase();
    await mockAuth(page, "/recover", { kind: "ok" });
    await reachSent(page);
    await expectOneH1(page);
    await expect(sentTitle(page)).toBeFocused();
    await expectNoBlocking(page);
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
    const stops = await tabStops(page, 2);
    expect(stops[0]).toMatch(/^Manda di nuovo la mail/);
    expect(stops[1]).toBe("Torna all'accesso");
    if (!isDesktop(info)) expect(await smallTouchAreas(page)).toEqual([]);
  });
});

// ======================================================================== Link scaduto

test.describe("/accesso/link-scaduto", () => {
  for (const [query, order] of [
    ["?tipo=conferma", ["Entra con la password"]],
    ["?tipo=password", ["Mandami un nuovo link", "Torna all'accesso"]],
  ] as const) {
    test(`${query}: axe, un solo h1, ordine del focus, aree di tocco`, async ({
      page,
    }, info) => {
      await page.goto(`/accesso/link-scaduto${query}`);
      await expectOneH1(page);
      await expectNoBlocking(page);
      expect(await tabStops(page, order.length)).toEqual(order);
      if (!isDesktop(info)) expect(await smallTouchAreas(page)).toEqual([]);
    });
  }
});

// ====================================================================== Consensi

test.describe("[CI-stack] /accesso/consensi", () => {
  test("stato normale: axe, un solo h1, ordine del focus, «Continua» spento", async ({
    page,
  }) => {
    test.skip(!keysConfigured(), keysSkipReason);
    // Created here, not with `createPasswordUser`: this person has no consents.
    const email = newAddress("consensi");
    const { data, error } = await admin().auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      app_metadata: { familynest_test_user: true },
    });
    expect(error).toBeNull();
    try {
      await page.goto("/accesso");
      await submitMailForm(
        page,
        { mode: "Entra", email, password: PASSWORD },
        () => expect(page).toHaveURL(/\/accesso\/consensi/, { timeout: 5000 }),
      );
      await expectOneH1(page);
      await expectNoBlocking(page);
      await expect(
        page.getByRole("button", { name: "Continua" }),
      ).toBeDisabled();
      await page.locator("body").focus();
      expect(await tabStops(page, TICKS.length + 1)).toEqual([
        ...TICKS,
        "Esci",
      ]);
    } finally {
      await admin().auth.admin.deleteUser(data.user!.id);
    }
  });
});

// ================================================================= Nuova password

test.describe("[CI-stack] /accesso/nuova-password", () => {
  async function needStack() {
    test.skip(!keysConfigured(), keysSkipReason);
    test.skip(!(await mailpitReachable()), mailpitSkipReason);
  }

  test("stato normale ed errori: axe, un solo h1, ordine del focus, errore del campo", async ({
    page,
  }, info) => {
    await needStack();
    const user = await createPasswordUser({ nest: true });
    try {
      await openRecoveryLink(page, user.email);
      await expectOneH1(page);
      await expectNoBlocking(page);
      // The copy of the address for the password manager is not focusable.
      await expect(page.locator("main input[type=email]")).toBeHidden();
      await expect(passwordField(page, "Nuova password")).toBeFocused();
      expect(await tabStops(page, 2)).toEqual([
        "Mostra la password",
        "Salva la password",
      ]);
      if (!isDesktop(info)) {
        await expect(
          page.getByRole("button", { name: "Chiudi" }),
        ).toBeVisible();
        expect(await smallTouchAreas(page)).toEqual([]);
      }
      const field = passwordField(page, "Nuova password");
      await untilHydrated(
        async () => {
          await field.fill("1234567", { timeout: 2000 });
          await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
        },
        () =>
          expect(field).toHaveAttribute("aria-invalid", "true", {
            timeout: 1000,
          }),
      );
      await expect(field).toBeFocused();
      await expectNoBlocking(page);
    } finally {
      await user.remove();
    }
  });
});
