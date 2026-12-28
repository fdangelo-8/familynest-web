import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Changes only «Chi lo vede» of an imported event: its other fields change
 * on the provider, and the database refuses them. Never throws.
 * `"private-at-source"` is an event private on its calendar, which is never
 * shown to the whole Nest.
 */
export async function saveImportedVisibility(
  supabase: SupabaseClient<Database>,
  eventId: string,
  visibility: Database["public"]["Enums"]["event_visibility"],
): Promise<"ok" | "private-at-source" | "failed"> {
  try {
    const { error } = await supabase
      .from("events")
      .update({ visibility })
      .eq("id", eventId);
    if (!error) return "ok";
    if (
      error.code === "42501" &&
      visibility === "household" &&
      (error.message ?? "").includes("private on its calendar")
    ) {
      return "private-at-source";
    }
    return "failed";
  } catch {
    return "failed";
  }
}
