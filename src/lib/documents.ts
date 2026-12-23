import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/*
 * Documents (#764, B17 #380): the labels of the topics, the signed address of a
 * file and the name of a saved file. No `server-only`: the page and the tests
 * use it too.
 */

export type DocumentTopic = Database["public"]["Enums"]["document_topic"];

/** The only place of the labels of the topics. */
export const DOCUMENT_TOPIC_LABELS = {
  home: "Casa",
  car: "Auto",
  school: "Scuola",
  pets: "Animali",
  warranties: "Garanzie e istruzioni",
  bills: "Bollette",
} as const satisfies Record<DocumentTopic, string>;

/** How long an address of a file works, in seconds. */
export const DOCUMENT_URL_SECONDS = 60;

export type DocumentFileUrlResult =
  | { ok: true; url: string }
  | { ok: false; reason: "not_found" | "network" | "server" };

/** Network or server, from the status of the answer (0 = it never arrived). */
const failureOf = (status: number): "network" | "server" =>
  status === 0 ? "network" : "server";

/**
 * A signed address to open or save the file of a document. `supabase` is the
 * client with the session of the person, never the administrative one: the rules
 * of the database decide who sees the document. One answer, `not_found`, for an
 * unknown id, another Nest, someone else's «Solo io», an upload not finished
 * and a deleted document. The address expires in 60 seconds and carries no name.
 */
export async function getDocumentFileUrl(
  supabase: SupabaseClient<Database>,
  documentId: string,
): Promise<DocumentFileUrlResult> {
  try {
    const row = await supabase
      .from("documents")
      .select("object_path, status")
      .eq("id", documentId)
      .maybeSingle();
    if (row.error) {
      // 400: the id is not a uuid, the same «not found» as any unknown id.
      if (row.status === 400) return { ok: false, reason: "not_found" };
      return { ok: false, reason: failureOf(row.status) };
    }
    if (!row.data || row.data.status !== "ready") {
      return { ok: false, reason: "not_found" };
    }
    const signed = await supabase.storage
      .from("documents")
      .createSignedUrl(row.data.object_path, DOCUMENT_URL_SECONDS);
    if (signed.error || !signed.data?.signedUrl) {
      const status = (signed.error as { status?: unknown } | null)?.status;
      // No status: the request did not arrive (storage-js wraps a thrown fetch).
      if (typeof status !== "number") return { ok: false, reason: "network" };
      if (status === 400 || status === 404) {
        return { ok: false, reason: "not_found" };
      }
      return { ok: false, reason: failureOf(status) };
    }
    return { ok: true, url: signed.data.signedUrl };
  } catch {
    return { ok: false, reason: "network" };
  }
}

const EXTENSIONS: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

/** The name of the saved file: the title with the extension of the type. */
export function documentFileName(title: string, mimeType: string): string {
  const name = title.replace(/[/\\:*?"<>|]/g, "-");
  const extension = EXTENSIONS[mimeType];
  if (!extension) return name;
  return name.toLowerCase().endsWith(extension) ? name : name + extension;
}
