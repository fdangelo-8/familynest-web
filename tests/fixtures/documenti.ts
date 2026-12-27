import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// Shared by the specs of the document files (#764): real files in the bucket
// `documents` of the local Supabase, uploaded the way the app does it (the
// function `start_document_upload`, the upload with the session of the person,
// `finish_document_upload`). Everything uses throwaway users and Nests.

export const MIME = "application/pdf";

export type StoredDocument = {
  id: string;
  path: string;
  bytes: Buffer;
};

/** Small and different for every file, so a swap of bytes is noticed. */
export const pdfBytes = (label: string) =>
  Buffer.from(`%PDF-1.4\n% ${label} ${randomUUID()}\n%%EOF\n`);

/**
 * A document of the person who owns `client`: the row, the file and (unless
 * `finish` is false) the passage to `ready`.
 */
export async function addDocument(
  client: SupabaseClient,
  options: {
    title: string;
    isPrivate?: boolean;
    /** Upload the file: false leaves the row `uploading` without a file. */
    upload?: boolean;
    /** Call `finish_document_upload`: false leaves it `uploading`. */
    finish?: boolean;
  },
): Promise<StoredDocument> {
  const bytes = pdfBytes(options.title);
  const started = await client.rpc("start_document_upload", {
    p_title: options.title,
    p_topic: "home",
    p_is_private: options.isPrivate ?? false,
    p_deadline_id: null,
    p_mime_type: MIME,
    p_size_bytes: bytes.length,
    p_page_count: null,
    p_client_request_id: randomUUID(),
  });
  const row = (
    started.data as { document_id: string; object_path: string }[]
  )?.[0];
  if (started.error || !row) {
    throw new Error(`Documento di prova non creato: ${options.title}`);
  }
  if (options.upload !== false) {
    const uploaded = await client.storage
      .from("documents")
      .upload(row.object_path, bytes, { contentType: MIME });
    if (uploaded.error) throw new Error("File di prova non caricato");
  }
  if (options.finish !== false && options.upload !== false) {
    const finished = await client.rpc("finish_document_upload", {
      p_document_id: row.document_id,
    });
    if (finished.error) throw new Error("Documento di prova non finito");
  }
  return { id: row.document_id, path: row.object_path, bytes };
}

/** True when the file is in the bucket (reading with the administrative key). */
export async function fileExists(
  admin: SupabaseClient,
  path: string,
): Promise<boolean> {
  const slash = path.indexOf("/");
  const folder = path.slice(0, slash);
  const name = path.slice(slash + 1);
  const listed = await admin.storage
    .from("documents")
    .list(folder, { search: name, limit: 100 });
  if (listed.error) throw new Error("Lettura del bucket fallita");
  return (listed.data ?? []).some((object) => object.name === name);
}

/** The names of the files in the folder of a Nest. */
export async function filesOfNest(
  admin: SupabaseClient,
  householdId: string,
): Promise<string[]> {
  const listed = await admin.storage
    .from("documents")
    .list(householdId, { limit: 1000 });
  if (listed.error) throw new Error("Lettura del bucket fallita");
  return (listed.data ?? []).map((object) => object.name);
}

/** What the server would remove now: `list_document_files_to_remove(100)`. */
export async function filesToRemove(admin: SupabaseClient): Promise<string[]> {
  const listed = await admin.rpc("list_document_files_to_remove", {
    p_limit: 100,
  });
  if (listed.error) throw new Error("Elenco dei file da togliere fallito");
  return ((listed.data ?? []) as { object_path: string }[]).map(
    (row) => row.object_path,
  );
}

/**
 * The work of `POST /api/storage-cleanup`, step by step as in
 * `src/app/api/storage-cleanup/route.ts`: ask for at most 100 files without a
 * row, remove them through the Storage API, until the list is empty, nothing
 * was removed or the time is over. The route itself needs
 * `STORAGE_CLEANUP_SECRET` (issue #845), which the test environment does not
 * have yet: until then the work is run here with the administrative key.
 */
export async function runCleanup(
  admin: SupabaseClient,
  budgetMs = 50_000,
): Promise<void> {
  const deadline = Date.now() + budgetMs;
  while (Date.now() < deadline) {
    const paths = await filesToRemove(admin);
    if (paths.length === 0) return;
    const removed = await admin.storage.from("documents").remove(paths);
    if (removed.error || !removed.data || removed.data.length === 0) return;
  }
}

/** A file in the bucket without a row, as left by a deleted document. */
export async function addOrphan(
  admin: SupabaseClient,
  householdId: string,
): Promise<string> {
  const path = `${householdId}/${randomUUID()}`;
  const uploaded = await admin.storage
    .from("documents")
    .upload(path, pdfBytes("orphan"), { contentType: MIME });
  if (uploaded.error) throw new Error("File orfano di prova non caricato");
  return path;
}
