import { createClient } from "@/lib/supabase/client";
import type { WishlistChild, WishlistsRead } from "./model";

/**
 * Reads, in the browser and with the session of the person (RLS applies),
 * only what the list of the wish lists shows: the children with name, colour
 * and birth date, and for each list the number of ideas, how many are taken
 * and whether a link is on. Never the title of an idea, the name of who gives,
 * the code of a link or a photo. Any failed read fails the whole read.
 */
export async function readWishlists(): Promise<WishlistsRead> {
  try {
    const supabase = createClient();
    const members = await supabase
      .from("household_members")
      .select("id, name, color, birth_date")
      .eq("kind", "child")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    if (members.error) return { ok: false };
    if (members.data.length === 0) return { ok: true, children: [] };

    const lists = await supabase
      .from("wishlists")
      .select("id, member_id")
      .in(
        "member_id",
        members.data.map((member) => member.id),
      );
    if (lists.error) return { ok: false };

    const now = new Date().toISOString();
    const links = await supabase
      .from("wishlist_share_links")
      .select("wishlist_id")
      .in(
        "wishlist_id",
        lists.data.map((list) => list.id),
      )
      .is("disabled_at", null)
      .gt("expires_at", now);
    if (links.error) return { ok: false };
    const shared = new Set(links.data.map((link) => link.wishlist_id));

    // Per list: the ids of the ideas (at most 50) and how many are taken.
    const counts = await Promise.all(
      lists.data.map(async (list) => {
        const items = await supabase
          .from("wishlist_items")
          .select("id")
          .eq("wishlist_id", list.id);
        if (items.error) return null;
        const ids = items.data.map((item) => item.id);
        let reserved = 0;
        if (ids.length > 0) {
          const taken = await supabase
            .from("wishlist_reservations")
            .select("item_id", { count: "exact", head: true })
            .in("item_id", ids);
          if (taken.error) return null;
          reserved = taken.count ?? 0;
        }
        return {
          memberId: list.member_id,
          listId: list.id,
          ideas: ids.length,
          reserved,
        };
      }),
    );
    if (counts.some((entry) => entry === null)) return { ok: false };

    const children: WishlistChild[] = members.data.map((member) => {
      const entry = counts.find((count) => count?.memberId === member.id);
      return {
        id: member.id,
        name: member.name,
        color: member.color,
        birthDate: member.birth_date,
        ideas: entry?.ideas ?? 0,
        reserved: entry?.reserved ?? 0,
        shared: entry ? shared.has(entry.listId) : false,
      };
    });
    return { ok: true, children };
  } catch {
    return { ok: false };
  }
}
