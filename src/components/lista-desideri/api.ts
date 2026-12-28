import { createClient } from "@/lib/supabase/client";
import type { LinkOccasion, Occasion } from "./model";

/*
 * The calls of the page of the wish list that run in the browser with the
 * session of the user (#32). The Nest is decided by the database from the
 * session: only ids and values are sent, in the body (`rpc` posts). Errors are
 * read only for their code and status, never shown or logged.
 */

export type Failure = "network" | "server";
export type WriteResult = { ok: true } | { ok: false; reason: Failure };

const failureOf = (status: number): Failure =>
  status === 0 ? "network" : "server";

export type ShareResult =
  | { ok: true; code: string; occasion: LinkOccasion }
  | { ok: false; reason: Failure };

/**
 * The active link of the list, as it is, or a new one for `occasion` («none»:
 * the database takes the nearest). The answer says the occasion the link has.
 */
export async function shareWishlist(
  childId: string,
  occasion: Occasion,
): Promise<ShareResult> {
  try {
    const { data, error, status } = await createClient().rpc("share_wishlist", {
      p_member_id: childId,
      p_occasion: occasion,
    });
    if (error) return { ok: false, reason: failureOf(status) };
    const row = Array.isArray(data) ? data[0] : undefined;
    if (typeof row?.code !== "string") return { ok: false, reason: "server" };
    return {
      ok: true,
      code: row.code,
      occasion: row.occasion === "birthday" ? "birthday" : "christmas",
    };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** «Link acceso» turned off: the link never works again. */
export async function disableWishlistLink(
  childId: string,
): Promise<WriteResult> {
  try {
    const { error, status } = await createClient().rpc(
      "disable_wishlist_share_link",
      { p_member_id: childId },
    );
    return error ? { ok: false, reason: failureOf(status) } : { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/**
 * An empty field goes as JSON `null`, with the key present. The generated
 * types show the nullable parameters of the function as «optional string»,
 * which would not let us write the key with `null`.
 */
const orNull = (text: string): string | undefined =>
  (text === "" ? null : text) as string | undefined;

/** A write on one idea: it may also find the idea gone (`42501`, 0 rows). */
export type IdeaWriteResult = WriteResult | { ok: false; reason: "gone" };

/**
 * «Salva»: always sends every field. The function of the database sets
 * `private_note = p_private_note` and keeps the occasion only when
 * `p_occasion` is null, so a missing key would wipe «Solo per noi». An empty
 * field is sent as `null`.
 */
export async function updateWishlistIdea(input: {
  itemId: string;
  title: string;
  note: string;
  occasion: "christmas" | "birthday" | "none";
  privateNote: string;
}): Promise<IdeaWriteResult> {
  try {
    const { error, status } = await createClient().rpc("update_wishlist_item", {
      p_item_id: input.itemId,
      p_title: input.title,
      p_note: orNull(input.note),
      p_occasion: input.occasion,
      p_private_note: orNull(input.privateNote),
    });
    if (!error) return { ok: true };
    if (error.code === "42501") return { ok: false, reason: "gone" };
    return { ok: false, reason: failureOf(status) };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** «Elimina l'idea» and «Segna come ricevuto»: with photo, booking and notification. */
export async function deleteWishlistIdea(
  itemId: string,
): Promise<IdeaWriteResult> {
  try {
    const { error, status } = await createClient().rpc("delete_wishlist_item", {
      p_item_id: itemId,
    });
    if (!error) return { ok: true };
    if (error.code === "42501") return { ok: false, reason: "gone" };
    return { ok: false, reason: failureOf(status) };
  } catch {
    return { ok: false, reason: "network" };
  }
}
