"use server";

import {
  IDEA_MAX,
  LINK_MAX,
  NOTE_MAX,
  isShopAddress,
  normalizeText,
  parsePrice,
  type Occasion,
} from "@/components/lista-desideri/model";
import { readShopLink } from "@/lib/shop-link";
import { createClient } from "@/lib/supabase/server";

/**
 * «Nuova idea» (#32 §5, A15 #548). The link, if there is one, is read here, on
 * the server, only for a signed-in adult of a Nest: the idea is then written
 * by the database with the session of the user (the Nest is decided by the
 * database, never by the browser), and the administrative client is never
 * used. Titles, notes, links and prices travel only in the body of this call:
 * nothing is logged and no error carries them.
 */

export type AddIdeaResult =
  | { ok: true; occasion: Occasion }
  | {
      ok: false;
      reason:
        | "empty"
        | "invalid-price"
        | "invalid-link"
        | "limit"
        | "network"
        | "server";
    };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OCCASIONS: ReadonlyArray<Occasion> = ["christmas", "birthday", "none"];

const text = (value: unknown, max: number): string =>
  typeof value === "string"
    ? Array.from(normalizeText(value)).slice(0, max).join("")
    : "";

export async function addWishlistIdea(input: {
  childId: string;
  idea: string;
  occasion: Occasion;
  note: string;
  privateNote: string;
  price: string;
  link: string;
}): Promise<AddIdeaResult> {
  if (typeof input?.childId !== "string" || !UUID.test(input.childId)) {
    return { ok: false, reason: "server" };
  }
  const occasion = OCCASIONS.find((value) => value === input.occasion);
  if (!occasion) return { ok: false, reason: "server" };
  const link = text(input.link, LINK_MAX);
  const idea = text(input.idea, IDEA_MAX);
  const note = text(input.note, NOTE_MAX);
  const privateNote = text(input.privateNote, NOTE_MAX);
  const priceText = text(input.price, 20);

  // The same rules as in the browser, again.
  const typedPrice = priceText === "" ? null : parsePrice(priceText);
  if (priceText !== "" && typedPrice === null) {
    return { ok: false, reason: "invalid-price" };
  }
  if (link !== "" && !isShopAddress(link)) {
    return { ok: false, reason: "invalid-link" };
  }
  if (link === "" && idea === "") return { ok: false, reason: "empty" };

  try {
    const supabase = await createClient();
    // The session is verified before any address is opened.
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return { ok: false, reason: "server" };
    const { data: householdId, error: householdError } = await supabase.rpc(
      "current_household_id",
    );
    if (householdError || !householdId) return { ok: false, reason: "server" };

    let title = idea;
    let shopName: string | null = null;
    let priceCents: number | null = typedPrice;
    let photo: { contentType: "image/webp"; base64: string } | null = null;
    if (link !== "") {
      // Before the address is opened: the child is a member of the Nest of the
      // user (the session, never the administrative client), and the reading is
      // within the usage limit. Any error means no: the link stays closed.
      const { data: child, error: childError } = await supabase
        .from("household_members")
        .select("id")
        .eq("id", input.childId)
        .eq("household_id", householdId)
        .eq("kind", "child")
        .maybeSingle();
      if (childError || !child) return { ok: false, reason: "server" };
      const { data: allowed, error: claimError } = await supabase.rpc(
        "claim_shop_link_read",
      );
      const read =
        !claimError && allowed === true
          ? await readShopLink(link)
          : ({ ok: false } as const);
      if (read.ok) {
        // What the parent wrote wins; the page only gives the rest.
        if (title === "") title = read.title ?? "";
        shopName = read.shopName;
        if (priceCents === null) priceCents = read.priceCents;
        photo = read.photo;
      }
      if (title === "") return { ok: false, reason: "empty" };
    }

    const { error } = await supabase.rpc("add_wishlist_item", {
      p_member_id: input.childId,
      p_title: title,
      p_occasion: occasion,
      ...(link !== "" ? { p_url: link } : {}),
      ...(shopName ? { p_shop_name: shopName } : {}),
      ...(priceCents !== null ? { p_price_cents: priceCents } : {}),
      ...(note !== "" ? { p_note: note } : {}),
      ...(privateNote !== "" ? { p_private_note: privateNote } : {}),
      ...(photo
        ? {
            p_photo_base64: photo.base64,
            p_photo_content_type: photo.contentType,
          }
        : {}),
    });
    if (!error) return { ok: true, occasion };
    if (error.code === "FN005") return { ok: false, reason: "limit" };
    return { ok: false, reason: "server" };
  } catch {
    return { ok: false, reason: "server" };
  }
}
