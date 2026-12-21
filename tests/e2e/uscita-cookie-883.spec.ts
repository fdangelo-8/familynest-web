import { expect, test } from "@playwright/test";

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

  test("CA-2: dopo l'uscita il link dell'invito rimette il suo cookie e porta a /invito", async ({
    context,
  }) => {
    await context.request.post("/auth/signout", { maxRedirects: 0 });
    const response = await context.request.get(`/invito/${TOKEN}`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(new URL(response.headers()["location"]!).pathname).toBe("/invito");
  });
});
