import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/*
 * The loop of the cleanup of the files of the documents (#764, #846), used by
 * `api/storage-cleanup`. It receives the administrative client, so it can be
 * tried with a fake one (no `server-only` here, for the same reason).
 *
 * One pass over the files of the bucket `documents` that have no row, page by
 * page, with a cursor on the path: a file that Storage cannot remove never stops
 * the files after it. The cursor moves to the last path of the page whatever the
 * outcome, so every file is listed at most once and the loop always ends; what
 * is left is tried again by the next run. Nothing is logged: paths, ids and the
 * messages of Storage stay on the server.
 */

type CleanupClient = Pick<SupabaseClient<Database>, "rpc" | "storage">;

const PAGE_SIZE = 100;

export async function removeOrphanDocumentFiles(
  admin: CleanupClient,
  deadline: number,
  now: () => number = Date.now,
): Promise<void> {
  // The time is checked before every call to the database or to Storage.
  const timeIsOver = () => now() >= deadline;
  const remove = (paths: string[]) =>
    admin.storage.from("documents").remove(paths);
  let cursor: string | null = null;

  while (!timeIsOver()) {
    const { data, error } = await admin.rpc("list_document_files_to_remove", {
      p_limit: PAGE_SIZE,
      // Without `p_after` the list starts from the beginning.
      ...(cursor === null ? {} : { p_after: cursor }),
    });
    if (error || !data || data.length === 0) return;
    const paths: string[] = data.map((row) => row.object_path);

    if (timeIsOver()) return;
    const page = await remove(paths);
    if (page.error) {
      // One file is enough to fail the whole page: try them one by one. The
      // errors of the single files are ignored, they stay in the list.
      for (const path of paths) {
        if (timeIsOver()) return;
        await remove([path]);
      }
    }
    cursor = paths.at(-1) ?? null;
  }
}
