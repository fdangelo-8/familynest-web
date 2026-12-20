import { expect, test } from "@playwright/test";

// The cleanup route of the document files (#764): the contract of the route.
// The cases that remove files need the secret of the server in the environment
// (`STORAGE_CLEANUP_SECRET`, at least 32 characters, the same one the test
// server uses) and the Supabase keys; without them they are skipped.

const PATH = "/api/storage-cleanup";
const secret = process.env.STORAGE_CLEANUP_SECRET ?? "";
const hasSecret = secret.length >= 32;

test("CA-9: ogni metodo diverso da POST riceve 405", async ({ request }) => {
  for (const method of ["GET", "PUT", "DELETE"] as const) {
    const response = await request.fetch(PATH, { method });
    expect(response.status(), method).toBe(405);
  }
});

test.describe("con il segreto di prova", () => {
  test.skip(!hasSecret, "STORAGE_CLEANUP_SECRET non impostato");

  test("CA-8: bearer mancante, sbagliato o malformato dà 401 con corpo vuoto", async ({
    request,
  }) => {
    for (const authorization of [
      undefined,
      "Bearer sbagliato-sbagliato-sbagliato-sbagliato",
      `Basic ${secret}`,
      "Bearer",
    ]) {
      const response = await request.post(PATH, {
        headers: authorization ? { authorization } : {},
      });
      expect(response.status()).toBe(401);
      expect(await response.text()).toBe("");
      expect(response.headers()["cache-control"]).toContain("no-store");
    }
  });

  test("CA-7, CA-10: con il segreto giusto risponde 202 e non dice altro", async ({
    request,
  }) => {
    const response = await request.post(PATH, {
      headers: { authorization: `Bearer ${secret}` },
    });
    expect(response.status()).toBe(202);
    expect(await response.text()).toBe('{"ok":true,"accepted":true}');
    expect(response.headers()["cache-control"]).toContain("no-store");
  });
});
