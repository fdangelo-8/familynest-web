import { expect, test } from "@playwright/test";

// The cleanup route of the document files (#764): the contract of the route.
// The 401 case needs the secret of the server in the environment
// (`STORAGE_CLEANUP_SECRET`, at least 32 characters, the same one the test
// server uses); without it, it is skipped.
//
// No test here sends the right secret: that call starts a real cleanup of the
// whole bucket, which would remove the orphans of the tests running at the same
// time. The 202 case is at the end of `documenti-pulizia-storage.spec.ts`.

const PATH = "/api/storage-cleanup";
const secret = process.env.STORAGE_CLEANUP_SECRET ?? "";
const hasSecret = secret.length >= 32;

test("CA-9, CA-10: ogni metodo diverso da POST riceve 405, con no-store e corpo vuoto", async ({
  request,
}) => {
  for (const method of ["GET", "PUT", "PATCH", "DELETE"] as const) {
    const response = await request.fetch(PATH, { method });
    expect(response.status(), method).toBe(405);
    expect(response.headers()["cache-control"], method).toContain("no-store");
    expect(response.headers()["allow"], method).toBe("POST");
    expect(await response.text(), method).toBe("");
  }
});

test.describe("senza il segreto nell'ambiente", () => {
  test.skip(hasSecret, "STORAGE_CLEANUP_SECRET è impostato");

  test("CA-9, CA-10: POST risponde 503 con corpo vuoto e no-store, anche con un bearer", async ({
    request,
  }) => {
    for (const headers of [
      {} as Record<string, string>,
      { authorization: "Bearer qualunque-cosa" },
    ]) {
      const response = await request.post(PATH, { headers });
      expect(response.status()).toBe(503);
      expect(await response.text()).toBe("");
      expect(response.headers()["cache-control"]).toContain("no-store");
    }
  });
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
});
