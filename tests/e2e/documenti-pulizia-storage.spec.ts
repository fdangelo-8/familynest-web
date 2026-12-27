import { expect, test } from "@playwright/test";
import {
  addDocument,
  addOrphan,
  fileExists,
  filesOfNest,
  filesToRemove,
  runCleanup,
} from "../fixtures/documenti";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import { withMemberNest, withRita } from "../fixtures/membro";

// The cleanup of the files of the documents (#764, CA-1…CA-7) with the real
// Storage of the local Supabase. The route `POST /api/storage-cleanup` answers
// before the work is done: `runCleanup` in `tests/fixtures/documenti.ts` runs
// the same function as the route and waits for it. The 401 of the route itself
// stays in `documenti-pulizia.spec.ts`; the 202 is the last test of this file,
// because it starts a real cleanup of the whole bucket.
//
// These tests run on the desktop project only, one after the other: the bucket
// is shared and the cleanup removes every file without a row, so two runs at the
// same time (desktop and mobile) could remove each other's orphans in the
// middle of a test. They have no page and no viewport.

test.describe.configure({ mode: "serial" });

test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Prove di Storage senza pagina: una sola volta, sul progetto desktop",
  );
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(120_000);
});

test("CA-1: il file di un documento eliminato non c'è più dopo la pulizia", async () => {
  await withMemberNest(async ({ user, householdId }) => {
    const gone = await addDocument(user.client, { title: "Da eliminare" });
    const kept = await addDocument(user.client, { title: "Da tenere" });
    expect(await fileExists(user.admin, gone.path)).toBe(true);

    const deleted = await user.client
      .from("documents")
      .delete()
      .eq("id", gone.id);
    expect(deleted.error).toBeNull();
    // The row is gone, the file stays until the server removes it.
    expect(await fileExists(user.admin, gone.path)).toBe(true);
    expect(await filesToRemove(user.admin)).toContain(gone.path);

    await runCleanup(user.admin);

    expect(await fileExists(user.admin, gone.path)).toBe(false);
    expect(await filesToRemove(user.admin)).not.toContain(gone.path);
    expect(await filesOfNest(user.admin, householdId)).toEqual([
      kept.path.split("/")[1],
    ]);
  });
});

test("CA-2: il file di un caricamento scaduto non c'è più dopo la pulizia", async () => {
  await withMemberNest(async ({ user, householdId }) => {
    const stale = await addDocument(user.client, {
      title: "Caricamento scaduto",
      finish: false,
    });
    const fresh = await addDocument(user.client, {
      title: "Caricamento in corso",
      finish: false,
    });
    // Two hours old, written with the administrative key.
    const aged = await user.admin
      .from("documents")
      .update({
        created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      })
      .eq("id", stale.id);
    expect(aged.error).toBeNull();
    const job = await user.admin.rpc("run_documents_job", {
      p_household_id: householdId,
    });
    expect(job.error).toBeNull();
    expect(job.data).toBe(1);

    await runCleanup(user.admin);

    expect(await fileExists(user.admin, stale.path)).toBe(false);
    // An upload still open keeps its file.
    expect(await fileExists(user.admin, fresh.path)).toBe(true);
  });
});

test("CA-3: chi esce dal Nest lascia il file «Solo io» alla pulizia, il condiviso resta", async () => {
  await withRita(async ({ user, u2, ritaId, householdId }) => {
    const mine = await addDocument(u2.client, {
      title: "Solo di Rita",
      isPrivate: true,
    });
    const shared = await addDocument(u2.client, { title: "Per gli adulti" });

    const left = await user.admin
      .from("household_members")
      .delete()
      .eq("id", ritaId);
    expect(left.error).toBeNull();

    await runCleanup(user.admin);

    expect(await fileExists(user.admin, mine.path)).toBe(false);
    expect(await fileExists(user.admin, shared.path)).toBe(true);
    // The other adult still downloads the shared file with their session.
    const downloaded = await user.client.storage
      .from("documents")
      .download(shared.path);
    expect(downloaded.error).toBeNull();
    expect(
      Buffer.from(await downloaded.data!.arrayBuffer()).equals(shared.bytes),
    ).toBe(true);
    expect(await filesOfNest(user.admin, householdId)).toEqual([
      shared.path.split("/")[1],
    ]);
  });
});

test("CA-4: con il Nest cancellato non resta nessun file con il suo prefisso", async () => {
  await withMemberNest(async ({ user, householdId }) => {
    const first = await addDocument(user.client, { title: "Primo" });
    const second = await addDocument(user.client, { title: "Secondo" });
    expect(await filesOfNest(user.admin, householdId)).toHaveLength(2);

    const removed = await user.admin
      .from("households")
      .delete()
      .eq("id", householdId);
    expect(removed.error).toBeNull();
    // The rows went with the Nest; the files wait for the server.
    expect(await fileExists(user.admin, first.path)).toBe(true);

    await runCleanup(user.admin);

    expect(await filesOfNest(user.admin, householdId)).toEqual([]);
    expect(await fileExists(user.admin, second.path)).toBe(false);
  });
});

test("CA-5: la pulizia non tocca i file che hanno una riga, in nessun Nest", async () => {
  await withMemberNest(async (nestA) => {
    await withMemberNest(async (nestB) => {
      const inA = await addDocument(nestA.user.client, { title: "Di A" });
      const inB = await addDocument(nestB.user.client, { title: "Di B" });
      const privateB = await addDocument(nestB.user.client, {
        title: "Solo di B",
        isPrivate: true,
      });
      const pendingA = await addDocument(nestA.user.client, {
        title: "In corso di A",
        finish: false,
      });
      const orphanA = await addOrphan(nestA.user.admin, nestA.householdId);
      const orphanB = await addOrphan(nestA.user.admin, nestB.householdId);

      await runCleanup(nestA.user.admin);

      expect(await fileExists(nestA.user.admin, orphanA)).toBe(false);
      expect(await fileExists(nestA.user.admin, orphanB)).toBe(false);
      for (const kept of [inA, inB, privateB, pendingA]) {
        expect(await fileExists(nestA.user.admin, kept.path), kept.path).toBe(
          true,
        );
      }
      // And they are still downloaded by their owners, byte for byte.
      const download = await nestB.user.client.storage
        .from("documents")
        .download(inB.path);
      expect(download.error).toBeNull();
      expect(
        Buffer.from(await download.data!.arrayBuffer()).equals(inB.bytes),
      ).toBe(true);
    });
  });
});

test("CA-6: con 150 file senza riga la pulizia li toglie tutti, 100 alla volta", async () => {
  test.setTimeout(240_000);
  await withMemberNest(async ({ user, householdId }) => {
    const paths: string[] = [];
    for (let batch = 0; batch < 15; batch += 1) {
      paths.push(
        ...(await Promise.all(
          Array.from({ length: 10 }, () => addOrphan(user.admin, householdId)),
        )),
      );
    }
    const kept = await addDocument(user.client, { title: "Con la sua riga" });
    expect(await filesOfNest(user.admin, householdId)).toHaveLength(151);
    // One call of the list gives 100 at most, however many there are.
    expect(
      (await filesToRemove(user.admin)).filter((path) =>
        path.startsWith(`${householdId}/`),
      ).length,
    ).toBeLessThanOrEqual(100);

    await runCleanup(user.admin);

    // Nothing of this Nest is left in the list, and only the file with a row
    // is in the bucket.
    expect(
      (await filesToRemove(user.admin)).filter((path) =>
        path.startsWith(`${householdId}/`),
      ),
    ).toEqual([]);
    expect(await filesOfNest(user.admin, householdId)).toEqual([
      kept.path.split("/")[1],
    ]);
  });
});

test("CA-7 (stato vuoto, solo la logica: il 202 della rotta attende #845): senza file da togliere nessun file cambia", async () => {
  await withMemberNest(async ({ user, householdId }) => {
    const kept = await addDocument(user.client, { title: "Unico" });
    await runCleanup(user.admin);
    const before = await filesOfNest(user.admin, householdId);
    await runCleanup(user.admin);
    expect(await filesOfNest(user.admin, householdId)).toEqual(before);
    expect(await fileExists(user.admin, kept.path)).toBe(true);
    expect(
      (await filesToRemove(user.admin)).filter((path) =>
        path.startsWith(`${householdId}/`),
      ),
    ).toEqual([]);
  });
});

// Keep it last: the route answers first and cleans the whole bucket afterwards,
// so it waits for its own orphan to be gone before the test ends.
test("CA-7, CA-10: con il segreto giusto risponde 202, non dice altro e poi fa la pulizia", async ({
  request,
}) => {
  const secret = process.env.STORAGE_CLEANUP_SECRET ?? "";
  test.skip(secret.length < 32, "STORAGE_CLEANUP_SECRET non impostato");
  await withMemberNest(async ({ user, householdId }) => {
    const orphan = await addOrphan(user.admin, householdId);

    const response = await request.post("/api/storage-cleanup", {
      headers: { authorization: `Bearer ${secret}` },
    });
    expect(response.status()).toBe(202);
    expect(await response.text()).toBe('{"ok":true,"accepted":true}');
    expect(response.headers()["cache-control"]).toContain("no-store");

    await expect
      .poll(() => fileExists(user.admin, orphan), { timeout: 60_000 })
      .toBe(false);
  });
});
