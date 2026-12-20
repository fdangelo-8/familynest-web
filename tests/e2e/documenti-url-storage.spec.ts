import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getDocumentFileUrl } from "../../src/lib/documents";
import type { Database } from "../../src/types/database";
import { addDocument, MIME } from "../fixtures/documenti";
import { withMemberNest, withRita } from "../fixtures/membro";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// The signed addresses of the document files (#764, CA-16…CA-20) with the real
// Storage of the local Supabase and the sessions of real (throwaway) adults.
// No page and no viewport: they run on the desktop project only.

test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Prove di Storage senza pagina: una sola volta, sul progetto desktop",
  );
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const typed = (client: SupabaseClient) =>
  client as unknown as SupabaseClient<Database>;

const NOT_FOUND = { ok: false, reason: "not_found" };

function tokenOf(url: string): { exp: number; iat: number } {
  const token = new URL(url).searchParams.get("token");
  expect(token).toBeTruthy();
  const payload = token!.split(".")[1]!;
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
}

test("CA-16: un altro adulto riceve l'indirizzo e scarica gli stessi byte con lo stesso tipo", async () => {
  await withRita(async ({ user, u2 }) => {
    const doc = await addDocument(user.client, { title: "Polizza casa" });

    const result = await getDocumentFileUrl(typed(u2.client), doc.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const response = await fetch(result.url);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain(MIME);
    expect(Buffer.from(await response.arrayBuffer()).equals(doc.bytes)).toBe(
      true,
    );
  });
});

test("CA-17: l'indirizzo dura 60 secondi e ha solo il token, senza titolo", async () => {
  await withMemberNest(async ({ user }) => {
    const doc = await addDocument(user.client, { title: "Garanzia lavatrice" });
    const result = await getDocumentFileUrl(typed(user.client), doc.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const url = new URL(result.url);
    const claims = tokenOf(result.url);
    expect(claims.exp - claims.iat).toBe(60);
    expect([...url.searchParams.keys()]).toEqual(["token"]);
    expect(decodeURIComponent(result.url)).not.toContain("Garanzia");
    expect(decodeURIComponent(result.url)).not.toContain("lavatrice");
    expect(result.url).not.toContain("download");
  });
});

test("CA-18: chi è di un altro Nest riceve not_found, come per un id a caso", async () => {
  await withMemberNest(async (nestA) => {
    await withMemberNest(async (nestB) => {
      const doc = await addDocument(nestA.user.client, { title: "Di A" });

      expect(
        await getDocumentFileUrl(typed(nestB.user.client), doc.id),
      ).toEqual(NOT_FOUND);
      expect(
        await getDocumentFileUrl(
          typed(nestB.user.client),
          "00000000-0000-4000-8000-000000000000",
        ),
      ).toEqual(NOT_FOUND);
      // Asking Storage directly on the path gives an error and no address.
      const direct = await nestB.user.client.storage
        .from("documents")
        .createSignedUrl(doc.path, 60);
      expect(direct.error).not.toBeNull();
      expect(direct.data?.signedUrl ?? null).toBeNull();
      // The owner still gets it.
      expect(
        (await getDocumentFileUrl(typed(nestA.user.client), doc.id)).ok,
      ).toBe(true);
    });
  });
});

test("CA-19: un documento «Solo io» è not_found per gli altri adulti, e dell'autore per l'autore", async () => {
  await withRita(async ({ user, u2 }) => {
    const doc = await addDocument(user.client, {
      title: "Referto",
      isPrivate: true,
    });

    expect(await getDocumentFileUrl(typed(u2.client), doc.id)).toEqual(
      NOT_FOUND,
    );
    const own = await getDocumentFileUrl(typed(user.client), doc.id);
    expect(own.ok).toBe(true);
    const direct = await u2.client.storage
      .from("documents")
      .createSignedUrl(doc.path, 60);
    expect(direct.error).not.toBeNull();
  });
});

test("CA-20: un caricamento non finito o un documento eliminato è not_found anche per l'autore", async () => {
  await withMemberNest(async ({ user }) => {
    const uploading = await addDocument(user.client, {
      title: "A metà",
      finish: false,
    });
    expect(await getDocumentFileUrl(typed(user.client), uploading.id)).toEqual(
      NOT_FOUND,
    );

    const deleted = await addDocument(user.client, { title: "Eliminato" });
    expect((await getDocumentFileUrl(typed(user.client), deleted.id)).ok).toBe(
      true,
    );
    const removal = await user.client
      .from("documents")
      .delete()
      .eq("id", deleted.id);
    expect(removal.error).toBeNull();
    expect(await getDocumentFileUrl(typed(user.client), deleted.id)).toEqual(
      NOT_FOUND,
    );
    // The file is still in the bucket until the cleanup, but no address leaves.
    const direct = await user.client.storage
      .from("documents")
      .createSignedUrl(deleted.path, 60);
    expect(direct.error).not.toBeNull();
  });
});
