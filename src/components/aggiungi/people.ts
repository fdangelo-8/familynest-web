import { createClient } from "../../lib/supabase/client";
import { memberInitials } from "../../lib/member-initials";
import type { MemberColor } from "../ui/Avatar/Avatar";

/** A person of the Nest as the Add sheets need it: name, colour and kind only. */
export type NestPerson = {
  id: string;
  name: string;
  color: MemberColor;
  kind: "adult" | "child" | "pet";
  /** Two letters when someone shares the first one (default 4 of the plan) */
  initials: string;
};

export type PeopleState =
  | { status: "loading" }
  /** The list could not be read; who the user is may still be known */
  | { status: "error"; meId: string | null }
  | { status: "ready"; people: NestPerson[]; meId: string | null };

/** What `loadPeople` gives back: the state once the read is over */
export type LoadedPeople = Exclude<PeopleState, { status: "loading" }>;

/**
 * The people of the signed-in user's Nest (RLS limits the read to it) and
 * which one is the user. Only what the sheet shows is read: the other people's
 * accounts are never read.
 */
export async function loadPeople(): Promise<LoadedPeople> {
  try {
    const supabase = createClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) return { status: "error", meId: null };
    const [members, me] = await Promise.all([
      supabase
        .from("household_members")
        .select("id, name, color, kind, created_at")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("household_members")
        .select("id")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    if (members.error || !members.data || me.error) {
      return { status: "error", meId: me.error ? null : (me.data?.id ?? null) };
    }
    const initials = memberInitials(
      members.data.map((row) => ({
        id: row.id,
        householdId: "nest",
        name: row.name,
        createdAt: row.created_at,
      })),
    );
    const people: NestPerson[] = members.data.map((row) => ({
      id: row.id,
      name: row.name,
      color: row.color,
      kind: row.kind,
      initials: initials.get(row.id) ?? "",
    }));
    return { status: "ready", people, meId: me.data?.id ?? null };
  } catch {
    return { status: "error", meId: null };
  }
}

/** The people with «you» first, then the others in the order of the Nest. */
export function meFirst(
  people: readonly NestPerson[],
  meId: string | null,
): NestPerson[] {
  const me = people.find((person) => person.id === meId);
  return [...(me ? [me] : []), ...people.filter((p) => p.id !== meId)];
}
