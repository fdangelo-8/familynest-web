import { expect, test } from "@playwright/test";
import { withInviteNest } from "../fixtures/invito";

// «Esci» cancella tutti i cookie legati alla persona (#883). Nessun utente
// serve: il browser riceve i cookie, poi preme l'uscita come farebbe il
// pulsante (POST /auth/signout).

const TOKEN = "a".repeat(64);

const PERSON_COOKIES = [
  { name: "familynest_invito", value: TOKEN, path: "/" },
  { name: "familynest_recupero", value: crypto.randomUUID(), path: "/" },
  { name: "link_indirizzo_richiesto", value: "password:a%40b.it", path: "/" },
  { name: "fn-calendar-oauth", value: "v1.x", path: "/calendari-collegati" },
  { name: "fn-calendar-link", value: "google.ok", path: "/" },
  { name: "sb-prova-auth-token", value: "x", path: "/" },
  { name: "sb-prova-auth-token.0", value: "x", path: "/" },
  { name: "sb-prova-auth-token-code-verifier", value: "x", path: "/" },
];

test.describe("uscita e cookie della persona (#883)", () => {
  test("CA-1/CA-3: dopo l'uscita non resta nessun cookie della persona; gli altri restano", async ({
    context,
    baseURL,
  }) => {
    const url = baseURL!;
    await context.addCookies([
      ...PERSON_COOKIES.map((c) => ({
        name: c.name,
        value: c.value,
        domain: new URL(url).hostname,
        path: c.path,
        httpOnly: true,
        sameSite: "Lax" as const,
      })),
      // Cookie estraneo e tecnico: l'uscita non lo tocca.
      { name: "tecnico_prova", value: "1", url },
    ]);
    const before = (await context.cookies()).map((c) => c.name);
    for (const { name } of PERSON_COOKIES) expect(before).toContain(name);

    const response = await context.request.post("/auth/signout", {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);

    const after = (await context.cookies()).map((c) => c.name);
    for (const { name } of PERSON_COOKIES) expect(after).not.toContain(name);
    expect(after).toContain("tecnico_prova");
  });

  test("CA-2: dopo l'uscita il link di un invito vero rimette il suo cookie e mostra il benvenuto", async ({
    page,
    context,
    baseURL,
  }) => {
    await withInviteNest(async ({ nest, addAdult, invite }) => {
      const invitation = await invite(await addAdult("Giulia"));
      await context.addCookies([
        { name: "familynest_invito", value: invitation.token, url: baseURL! },
      ]);
      await context.request.post("/auth/signout", { maxRedirects: 0 });
      const cleared = (await context.cookies()).map((c) => c.name);
      expect(cleared).not.toContain("familynest_invito");

      await page.goto(`/invito/${invitation.token}`);
      await expect(page).toHaveURL(`${new URL(baseURL!).origin}/invito`);
      const cookie = (await context.cookies()).find(
        (c) => c.name === "familynest_invito",
      );
      expect(cookie?.value).toBe(invitation.token);

      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toHaveCount(1);
      await expect(h1).toContainText(nest);
      await expect(h1).not.toHaveText("Questo invito non vale più.");
      await expect(h1).not.toHaveText("Invito non più valido");
    });
  });
});
