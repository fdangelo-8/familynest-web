import { createClient } from "@/lib/supabase/client";
import type { ChildIdeas, SpacesRead } from "./model";

/**
 * Reads, in the browser and with the session of the person (RLS applies),
 * only what Spazi shows: the names of the animals when Animali has a route,
 * the names of the children and the number of ideas of each when Liste dei
 * desideri has one. Never birth dates, colours, accounts, nor the titles,
 * prices or links of the ideas. Any failed read fails the whole read.
 */
export async function readSpaces(want: {
  pets: boolean;
  children: boolean;
}): Promise<SpacesRead> {
  try {
    const supabase = createClient();
    const kinds: Array<"pet" | "child"> = [];
    if (want.pets) kinds.push("pet");
    if (want.children) kinds.push("child");
    if (kinds.length === 0) return { ok: true, pets: [], children: [] };

    const members = await supabase
      .from("household_members")
      .select("id, name, kind")
      .in("kind", kinds)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    if (members.error) return { ok: false };

    const pets = members.data.filter((m) => m.kind === "pet");
    const kids = members.data.filter((m) => m.kind === "child");

    let children: ChildIdeas[] = [];
    if (want.children && kids.length > 0) {
      const wishlists = await supabase
        .from("wishlists")
        .select("id, member_id")
        .in(
          "member_id",
          kids.map((kid) => kid.id),
        );
      if (wishlists.error) return { ok: false };

      // Only the count of the ideas of each list, never the ideas.
      const counts = await Promise.all(
        wishlists.data.map(async (list) => {
          const result = await supabase
            .from("wishlist_items")
            .select("id", { count: "exact", head: true })
            .eq("wishlist_id", list.id);
          return result.error
            ? null
            : { memberId: list.member_id, count: result.count ?? 0 };
        }),
      );
      if (counts.some((entry) => entry === null)) return { ok: false };

      children = kids.map((kid) => ({
        name: kid.name,
        ideas: counts.reduce(
          (sum, entry) =>
            entry?.memberId === kid.id ? sum + entry.count : sum,
          0,
        ),
      }));
    }

    return { ok: true, pets: pets.map((pet) => pet.name), children };
  } catch {
    return { ok: false };
  }
}
