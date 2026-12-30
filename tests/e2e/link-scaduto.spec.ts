import { expect, test, type Page } from "@playwright/test";
import { LINK_ADDRESS_COOKIE_NAME } from "../../src/lib/auth/link-address-cookie";
import { pageTitle } from "../../src/lib/brand";
import {
  createPasswordUser,
  h1,
  keysConfigured,
  keysSkipReason,
  mailField,
  mailpitReachable,
  mailpitSkipReason,
  newAddress,
  newClientIp,
  removeByEmail,
  signInContext,
  submitButton,
  submitMailForm,
  untilHydrated,
  waitForMails,
} from "../fixtures/accesso-password";
import { setInviteCookie } from "../fixtures/invito-ingresso";
import { SEED_HOME_B, adminClient, withInviteNest } from "../fixtures/invito";

// The expired link (A23 #556, CA-16 … CA-29, CA-31 … CA-34, CA-37): the real
// page `/accesso/link-scaduto`, the cookie of the address and the two requests.
// Real accounts, mails (Mailpit) and invitations of the local stack; every test
// creates and deletes its own.

test.use({ locale: "it-IT" });

const PASSWORD_URL = "/accesso/link-scaduto?tipo=password";
const INVITE_URL = "/accesso/link-scaduto?tipo=invito";
const REQUEST = "**/accesso/link-scaduto/richiesta";
const SENT_PASSWORD =
  "Richiesta mandata. Se l'indirizzo è giusto, il link nuovo arriva tra poco.";
const FAILED =
  "Non siamo riusciti a mandare la richiesta. Controlla la connessione e riprova.";
const NO_NAME = "Gli inviti valgono 7 giorni e per una persona sola.";

async function needStack() {
  test.skip(!keysConfigured(), keysSkipReason);
  test.skip(!(await mailpitReachable()), mailpitSkipReason);
}

const main = (page: Page) => page.getByRole("main");
const newLink = (page: Page) =>
  page.getByRole("button", { name: "Mandami un link nuovo", exact: true });
const askInvite = (page: Page) =>
  page.getByRole("button", { name: "Chiedi un link nuovo", exact: true });
const sent = (page: Page) =>
  page.getByRole("button", { name: "Richiesta mandata", exact: true });

const addressCookie = async (page: Page) =>
  (await page.context().cookies()).find(
    (cookie) => cookie.name === LINK_ADDRESS_COOKIE_NAME,
  );

/** Writes the cookie of the address the way the access pages do. */
async function remember(
  page: Page,
  baseURL: string,
  kind: "password" | "conferma",
  email: string,
) {
  const response = await page.request.post("/accesso/indirizzo", {
    headers: { Origin: new URL(baseURL).origin },
    data: { kind, email },
  });
  expect(response.status()).toBe(204);
}

/** Keeps the bodies of documents and fetches and the addresses visited. */
function record(page: Page) {
  const bodies: Array<Promise<string>> = [];
  const urls: string[] = [];
  page.on("response", (response) => {
    const type = response.request().resourceType();
    if (type === "document" || type === "fetch" || type === "xhr") {
      bodies.push(response.text().catch(() => ""));
    }
  });
  page.on("framenavigated", (frame) => urls.push(frame.url()));
  return {
    urls,
    text: async () => (await Promise.all(bodies)).join("\n"),
  };
}

test.describe("link scaduto: password e conferma", () => {
  test("CA-16, CA-23: chiesto il link della password, la pagina offre di mandarne uno nuovo senza mai mostrare l'indirizzo", async ({
    page,
  }, info) => {
    await needStack();
    const user = await createPasswordUser();
    try {
      await page.goto("/accesso/password-dimenticata");
      await untilHydrated(
        async () => {
          await mailField(page).fill(user.email, { timeout: 2000 });
          await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
        },
        () =>
          expect(
            page.getByRole("heading", { level: 1, name: "Guarda la posta" }),
          ).toBeVisible({ timeout: 8000 }),
      );
      const cookie = await addressCookie(page);
      expect(cookie?.httpOnly).toBe(true);
      expect(cookie?.sameSite).toBe("Lax");
      const lasts = (cookie?.expires ?? 0) - Date.now() / 1000;
      expect(lasts).toBeGreaterThan(86_000);
      expect(lasts).toBeLessThanOrEqual(86_400);

      const seen = record(page);
      await page.goto(PASSWORD_URL);
      await expect(h1(page)).toHaveText("Questo link non vale più");
      await expect(main(page).locator(".pagina-sistema__testo")).toHaveText(
        "Il link per la password vale un'ora e si usa una volta sola. Te ne mandiamo subito uno nuovo, allo stesso indirizzo.",
      );
      await expect(newLink(page)).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Torna all'accesso" }),
      ).toHaveAttribute("href", "/accesso");
      const eyebrow = main(page).getByText("Link scaduto", { exact: true });
      if (info.project.name === "mobile") {
        await expect(eyebrow).toBeVisible();
      } else {
        await expect(eyebrow).toBeHidden();
        const icon = main(page).locator(".pagina-sistema__icona");
        await expect(icon).toBeVisible();
        await expect(icon).toHaveAttribute("aria-hidden", "true");
        await expect(page.locator(".accesso-cornice__frase")).toHaveText(
          "Succede.",
        );
        // The second link starts flush with the group (board 06): same left
        // edge and no padding before its text.
        const other = page.getByRole("link", { name: "Torna all'accesso" });
        await expect(other).toHaveCSS("padding-left", "0px");
        const group = main(page).locator(".pagina-sistema__gruppo");
        expect(
          Math.abs(
            (await other.boundingBox())!.x - (await group.boundingBox())!.x,
          ),
        ).toBeLessThanOrEqual(1);
      }
      const received = await seen.text();
      // The record is not empty, so the absence of the address means something
      expect(received).toContain("Questo link non vale più");
      expect(received).not.toContain(user.email);
      for (const url of seen.urls) expect(url).not.toContain("@");
    } finally {
      await user.remove();
    }
  });

  test("CA-17, CA-33: «Mandami un link nuovo» manda la mail, dice «Richiesta mandata» e dimentica l'indirizzo", async ({
    page,
    baseURL,
  }) => {
    await needStack();
    const user = await createPasswordUser();
    try {
      // A client of its own for the limit per IP (#1087)
      await page.setExtraHTTPHeaders({ "x-forwarded-for": newClientIp() });
      await remember(page, baseURL!, "password", user.email);
      const seen = record(page);
      let requests = 0;
      page.on("request", (request) => {
        if (request.url().endsWith("/link-scaduto/richiesta")) requests += 1;
      });
      await page.goto(PASSWORD_URL);
      await newLink(page).focus();
      await untilHydrated(
        () => newLink(page).click({ timeout: 1000 }),
        () => expect(sent(page)).toBeVisible({ timeout: 5000 }),
      );
      await expect(sent(page)).toHaveAttribute("aria-disabled", "true");
      await expect(sent(page)).toBeFocused();
      const status = main(page).getByRole("status");
      await expect(status).toHaveText(SENT_PASSWORD);
      await sent(page).click({ force: true });
      // A request of the page made after the tap: once it has its answer, one
      // started by the tap would have been seen too.
      await page.evaluate(() => fetch(location.href, { method: "HEAD" }));
      expect(requests).toBe(1);
      await expect(sent(page)).toBeFocused();
      const [mail] = await waitForMails(user.email);
      expect(mail?.subject).toBe("Scegli una nuova password per FamilyNest");
      expect(await addressCookie(page)).toBeUndefined();
      expect(await seen.text()).not.toContain(user.email);
      for (const url of seen.urls) expect(url).not.toContain("@");
    } finally {
      await user.remove();
    }
  });

  test("entrare con la password dimentica l'indirizzo", async ({
    page,
    baseURL,
  }) => {
    await needStack();
    const user = await createPasswordUser({ nest: true });
    try {
      await remember(page, baseURL!, "password", user.email);
      expect(await addressCookie(page)).toBeDefined();
      await page.goto("/accesso");
      await submitMailForm(
        page,
        { mode: "Entra", email: user.email, password: user.password },
        () => expect(page).toHaveURL(/\/oggi$/, { timeout: 10_000 }),
      );
      await expect.poll(() => addressCookie(page)).toBeUndefined();
    } finally {
      await user.remove();
    }
  });

  test("CA-18: «Richiesta mandata» dura 60 secondi", async ({
    page,
    baseURL,
  }) => {
    await remember(page, baseURL!, "password", newAddress("orologio"));
    await page.route(REQUEST, (route) => route.fulfill({ status: 200 }));
    const start = new Date("2026-10-20T15:00:00+02:00");
    await page.clock.install({ time: start });
    await page.goto(PASSWORD_URL);
    await page.clock.pauseAt(new Date(start.getTime() + 30_000));
    await untilHydrated(
      () => newLink(page).click({ timeout: 1000 }),
      () => expect(sent(page)).toBeVisible({ timeout: 2000 }),
    );
    await page.clock.runFor(59_000);
    await expect(sent(page)).toHaveAttribute("aria-disabled", "true");
    await page.clock.runFor(1_000);
    await expect(newLink(page)).toBeVisible();
    await expect(newLink(page)).not.toHaveAttribute("aria-disabled", "true");
  });

  test("CA-20: chi ha appena creato l'account riceve una nuova mail di conferma", async ({
    page,
  }) => {
    await needStack();
    const address = newAddress();
    try {
      await page.setExtraHTTPHeaders({ "x-forwarded-for": newClientIp() });
      await page.goto("/accesso");
      await submitMailForm(
        page,
        { mode: "Registrati", email: address, password: "pw-di-prova-7931" },
        () =>
          expect(
            page.getByRole("heading", {
              level: 1,
              name: "Conferma la tua mail",
            }),
          ).toBeVisible({ timeout: 10_000 }),
      );
      await waitForMails(address);
      const firstMail = Date.now();
      await page.goto("/accesso/link-scaduto");
      await expect(newLink(page)).toBeVisible();
      // The local Auth server sends one mail a second to the same address
      // (`max_frequency` in supabase/config.toml).
      await expect
        .poll(() => Date.now() - firstMail, { timeout: 5000 })
        .toBeGreaterThan(1100);
      await untilHydrated(
        () => newLink(page).click({ timeout: 1000 }),
        () => expect(sent(page)).toBeVisible({ timeout: 5000 }),
      );
      const mails = await waitForMails(address, 2);
      expect(mails.map((mail) => mail.subject)).toEqual([
        "Conferma il tuo indirizzo per FamilyNest",
        "Conferma il tuo indirizzo per FamilyNest",
      ]);
    } finally {
      await removeByEmail(address);
    }
  });

  test("CA-19, CA-37: senza indirizzo ricordato il pulsante porta al modulo", async ({
    page,
  }) => {
    await page.goto(PASSWORD_URL);
    await expect(
      page.getByRole("link", { name: "Mandami un nuovo link" }),
    ).toHaveAttribute("href", "/accesso/password-dimenticata");
    await page.goto("/accesso/link-scaduto?tipo=conferma");
    await expect(
      page.getByRole("link", { name: "Entra con la password" }),
    ).toHaveAttribute("href", "/accesso");
    await expect(main(page).getByRole("link")).toHaveCount(1);
    await expect(main(page).getByRole("button")).toHaveCount(0);
  });

  test("CA-21, CA-32: un tipo sconosciuto è la conferma; i titoli del browser", async ({
    page,
  }) => {
    await page.goto("/accesso/link-scaduto?tipo=qualsiasi");
    await expect(main(page).locator(".pagina-sistema__testo")).toContainText(
      "I link nelle nostre mail valgono un'ora",
    );
    await expect(page).toHaveTitle(pageTitle("Link scaduto"));
    await page.goto(PASSWORD_URL);
    await expect(page).toHaveTitle(pageTitle("Link scaduto"));
    await page.goto(INVITE_URL);
    await expect(page).toHaveTitle(pageTitle("Invito scaduto"));
  });

  test("CA-22, CA-34: se la richiesta non riesce compare un solo avviso e il pulsante resta attivo", async ({
    page,
    baseURL,
  }) => {
    await remember(page, baseURL!, "password", newAddress("errore"));
    let status = 500;
    await page.route(REQUEST, (route) => route.fulfill({ status }));
    await page.goto(PASSWORD_URL);
    await newLink(page).focus();
    const alert = main(page).getByRole("alert");
    await untilHydrated(
      () => newLink(page).click({ timeout: 1000 }),
      () => expect(alert).toBeVisible({ timeout: 2000 }),
    );
    await expect(alert).toHaveCount(1);
    await expect(alert).toHaveText(FAILED);
    await expect(newLink(page)).toBeFocused();
    await expect(newLink(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(sent(page)).toHaveCount(0);
    status = 200;
    await newLink(page).click();
    await expect(sent(page)).toBeVisible();
    await expect(alert).toHaveCount(0);
  });

  test("CA-24: intestazioni di tutte le varianti", async ({ request }) => {
    for (const url of [
      PASSWORD_URL,
      INVITE_URL,
      "/accesso/link-scaduto?tipo=conferma",
      "/accesso/link-scaduto",
    ]) {
      const headers = (await request.get(url)).headers();
      expect(headers["cache-control"], url).toContain("no-store");
      expect(headers["referrer-policy"], url).toBe("no-referrer");
      expect(headers["x-robots-tag"], url).toContain("noindex");
    }
  });

  test("CA-25: un adulto con l'accesso fatto e un Nest va a /oggi", async ({
    page,
    baseURL,
  }) => {
    await needStack();
    const user = await createPasswordUser({ nest: true });
    try {
      await signInContext(page.context(), baseURL!, user);
      await page.goto(PASSWORD_URL);
      await expect(page).toHaveURL(/\/oggi$/);
    } finally {
      await user.remove();
    }
  });

  test("le due richieste rifiutano chi arriva da un'altra origine", async ({
    request,
  }) => {
    const headers = { Origin: "https://esempio.test" };
    const write = await request.post("/accesso/indirizzo", {
      headers,
      data: { kind: "password", email: "x@example.test" },
    });
    expect(write.status()).toBe(403);
    expect(write.headers()["set-cookie"]).toBeUndefined();
    const ask = await request.post("/accesso/link-scaduto/richiesta", {
      headers,
      data: { tipo: "password" },
    });
    expect(ask.status()).toBe(403);
  });
});

test.describe("link scaduto: invito", () => {
  test("CA-26, CA-27, CA-29, CA-33: nome di chi ha invitato, avviso solo a lei e niente altro del Nest", async ({
    page,
    baseURL,
  }, info) => {
    await needStack();
    await withInviteNest(async (nest) => {
      await nest.addAdult("Bruno");
      const guest = await nest.addAdult("Giulia");
      const invite = await nest.invite(guest, "expired");
      await setInviteCookie(page, baseURL!, invite.token);
      const seen = record(page);
      await page.goto(INVITE_URL);
      await expect(h1(page)).toHaveText("Questo invito non vale più");
      const gesture = info.project.name === "mobile" ? "tocco" : "clic";
      await expect(
        main(page).getByText(
          `Gli inviti valgono 7 giorni e per una persona sola. Chiedine uno nuovo: avvisiamo Ilaria, che te lo manda con un ${gesture}.`,
          { exact: true },
        ),
      ).toBeVisible();
      const other = page.getByRole("link", {
        name: "Ho già un account: entra",
      });
      await expect(other).toHaveAttribute("href", "/accesso");
      const eyebrow = main(page).getByText("Invito scaduto", { exact: true });
      if (info.project.name === "mobile") {
        await expect(eyebrow).toBeVisible();
      } else {
        await expect(eyebrow).toBeHidden();
        const icon = main(page).locator(".pagina-sistema__icona");
        await expect(icon).toBeVisible();
        await expect(icon).toHaveAttribute("aria-hidden", "true");
        const centre = async (locator: typeof other) => {
          const box = (await locator.boundingBox())!;
          return box.x + box.width / 2;
        };
        const group = main(page).locator(".pagina-sistema__gruppo");
        expect(
          Math.abs((await centre(other)) - (await centre(group))),
        ).toBeLessThanOrEqual(1);
      }
      await untilHydrated(
        () => askInvite(page).click({ timeout: 1000 }),
        () => expect(sent(page)).toBeVisible({ timeout: 5000 }),
      );
      await expect(sent(page)).toHaveAttribute("aria-disabled", "true");
      await expect(main(page).getByRole("status")).toHaveText(
        "Richiesta mandata: abbiamo avvisato Ilaria.",
      );

      const { data, error } = await adminClient()
        .from("notifications")
        .select("recipient_member_id, actor_member_id, household_id")
        .eq("kind", "invitation_link_requested")
        .in("household_id", [nest.householdId, SEED_HOME_B]);
      expect(error).toBeNull();
      expect(data).toEqual([
        {
          recipient_member_id: nest.adminMemberId,
          actor_member_id: guest,
          household_id: nest.householdId,
        },
      ]);

      const text = await seen.text();
      expect(text).toContain("Ilaria");
      // Bruno and Giulia (the invited person) are the other members of the Nest
      for (const secret of [invite.token, nest.nest, "Bruno", "Giulia"]) {
        expect(text).not.toContain(secret);
      }
      for (const url of seen.urls) expect(url).not.toContain(invite.token);
    });
  });

  test("CA-27: per l'invito «Richiesta mandata» dura 60 secondi e un secondo tocco non chiede di nuovo", async ({
    page,
    baseURL,
  }) => {
    await needStack();
    await withInviteNest(async (nest) => {
      const invite = await nest.invite(
        await nest.addAdult("Giulia"),
        "expired",
      );
      await setInviteCookie(page, baseURL!, invite.token);
      let requests = 0;
      await page.route(REQUEST, (route) => {
        requests += 1;
        return route.fulfill({ status: 200 });
      });
      const start = new Date();
      await page.clock.install({ time: start });
      await page.goto(INVITE_URL);
      await page.clock.pauseAt(new Date(start.getTime() + 30_000));
      await untilHydrated(
        () => askInvite(page).click({ timeout: 1000 }),
        () => expect(sent(page)).toBeVisible({ timeout: 2000 }),
      );
      await sent(page).click({ force: true });
      await page.clock.runFor(59_000);
      await expect(sent(page)).toHaveAttribute("aria-disabled", "true");
      expect(requests).toBe(1);
      await page.clock.runFor(1_000);
      await expect(askInvite(page)).toBeVisible();
      await expect(askInvite(page)).not.toHaveAttribute(
        "aria-disabled",
        "true",
      );
    });
  });

  test("CA-28: invito revocato, già usato o senza cookie, nessun nome e nessuna richiesta", async ({
    page,
    baseURL,
  }) => {
    await needStack();
    await withInviteNest(async (nest) => {
      const guest = await nest.addAdult("Giulia");
      const revoked = await nest.invite(guest, "revoked");
      const used = await nest.invite(await nest.addAdult("Bruno"), "accepted");
      for (const cookie of [null, revoked.token, used.token]) {
        if (cookie) await setInviteCookie(page, baseURL!, cookie);
        await page.goto(INVITE_URL);
        await expect(main(page).locator(".pagina-sistema__testo")).toHaveText(
          NO_NAME,
        );
        await expect(askInvite(page)).toHaveCount(0);
        await expect(main(page)).not.toContainText("Ilaria");
        await expect(
          page.getByRole("link", { name: "Ho già un account: entra" }),
        ).toHaveAttribute("href", "/accesso");
      }
    });
  });
});

test("CA-31: a 390 px il primo testo parte a 242 e il marchio a 60", async ({
  page,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "mobile", "misure del telefono");
  const top = async (selector: string) =>
    (await page.locator(selector).first().boundingBox())!.y;
  const measure = async (url: string) => {
    await page.goto(url);
    await expect(h1(page)).toBeVisible();
    expect(
      Math.abs((await top(".pagina-sistema__sopra")) - 242),
      url,
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs((await top("main .marchio__intero")) - 60),
      url,
    ).toBeLessThanOrEqual(1);
  };
  await measure(INVITE_URL);
  await measure(PASSWORD_URL);
  await measure("/accesso/link-scaduto?tipo=conferma");
  await remember(page, baseURL!, "password", newAddress("misure"));
  await measure(PASSWORD_URL);
});

test("CA-31: la 404 vera, dentro la cornice, parte anche lei a 242 (390 px)", async ({
  page,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "mobile", "misure del telefono");
  await needStack();
  const user = await createPasswordUser({ nest: true });
  try {
    await signInContext(page.context(), baseURL!, user);
    await page.goto("/indirizzo-che-non-esiste");
    const eyebrow = page.getByText("Pagina non trovata", { exact: true });
    await expect(eyebrow).toBeVisible();
    // Inside the frame the 242 px are counted from the start of the content
    // area, under the top bar (decision recorded in #868).
    const content = (await page.getByRole("main").boundingBox())!;
    expect(
      Math.abs((await eyebrow.boundingBox())!.y - content.y - 242),
    ).toBeLessThanOrEqual(1);
  } finally {
    await user.remove();
  }
});
