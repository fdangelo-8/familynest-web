import "server-only";
import { hasAppRoute } from "@/lib/app-routes";
import { memberInitials } from "@/lib/member-initials";
import type { MemberColorCode } from "@/lib/member-colors";
import { MAX_HOUSEHOLD_MEMBERS } from "@/lib/household-limits";
import type { NestFrameData } from "@/lib/nest-frame";
import { createClient } from "@/lib/supabase/server";
import {
  barLine,
  childLine,
  inviteLine,
  inviteNote,
  petLine,
  type NestData,
  type NestInviteRow,
  type NestMemberRow,
  type NestState,
} from "./model";
import { it } from "./messages/it";

/** Route of the page of the proposals: the row shows only when it exists. */
const PROPOSALS_ROUTE = "/propositi";

/**
 * Reads the Nest for `/nest`. Only what the page shows leaves the server:
 * names, colours, initials and texts already written. Never a date of birth,
 * an account or (for anyone) the token of an invitation. `null` on any error:
 * the page shows the error of the whole page and nothing partial.
 */
export async function loadNest(frame: NestFrameData): Promise<NestData | null> {
  if (frame.nestName === null || !frame.me) return null;
  const supabase = await createClient();
  const { data: householdId, error: householdError } = await supabase.rpc(
    "current_household_id",
  );
  if (householdError || !householdId) return null;

  const members = await supabase
    .from("household_members")
    .select("id, kind, name, color, birth_date, user_id, is_admin, created_at")
    .eq("household_id", householdId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (members.error) return null;

  // The colour is unique in the Nest: it tells which row is the user.
  const myColor = frame.me.color;
  const mine = members.data.find((m) => m.color === myColor);
  if (!mine) return null;
  const admin = mine.is_admin;

  const species = new Map<string, "dog" | "cat" | "other" | null>();
  if (members.data.some((m) => m.kind === "pet")) {
    const profiles = await supabase
      .from("pet_profiles")
      .select("member_id, species")
      .eq("household_id", householdId);
    if (profiles.error) return null;
    for (const profile of profiles.data) {
      species.set(profile.member_id, profile.species);
    }
  }

  // Only who organizes can read invitations: the others never ask. Member and
  // dates only, never the token.
  const invitations = new Map<
    string,
    { createdAt: string; expiresAt: string }
  >();
  if (admin) {
    const pending = await supabase
      .from("invitations")
      .select("member_id, created_at, expires_at")
      .eq("household_id", householdId)
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    if (pending.error) return null;
    for (const invitation of pending.data) {
      // The last one wins: a person has one pending invitation at a time.
      invitations.set(invitation.member_id, {
        createdAt: invitation.created_at,
        expiresAt: invitation.expires_at,
      });
    }
  }

  const initials = memberInitials(
    members.data.map((m) => ({
      id: m.id,
      householdId,
      name: m.name,
      createdAt: m.created_at,
    })),
  );
  const initialsOf = (id: string) => initials.get(id) ?? "";

  const withAccount = members.data.filter(
    (m) => m.kind === "adult" && m.user_id !== null,
  );
  const invited = members.data.filter(
    (m) => m.kind === "adult" && m.user_id === null,
  );
  const children = members.data.filter((m) => m.kind === "child");
  const pets = members.data.filter((m) => m.kind === "pet");

  const toRow = (m: (typeof members.data)[number]): NestMemberRow => {
    const isMe = m.id === mine.id;
    const line = isMe
      ? it.you
      : m.kind === "adult"
        ? null
        : m.kind === "child"
          ? childLine(m.birth_date)
          : petLine(species.get(m.id) ?? null, m.birth_date);
    return {
      id: m.id,
      kind: m.kind,
      name: m.name,
      color: m.color,
      initials: initialsOf(m.id),
      isMe,
      line,
      href: isMe
        ? "/profilo"
        : m.kind === "child"
          ? `/figli/${m.id}`
          : `/membri/${m.id}`,
    };
  };

  // You first, then the other adults with an account, then the children.
  const people = [
    ...withAccount.filter((m) => m.id === mine.id),
    ...withAccount.filter((m) => m.id !== mine.id),
    ...children,
  ].map(toRow);

  const invites = invited.map((m): NestInviteRow => {
    const invitation = invitations.get(m.id) ?? null;
    return {
      id: m.id,
      name: m.name,
      color: m.color,
      initials: initialsOf(m.id),
      line: admin ? inviteLine(invitation) : it.inviteWaiting,
      actions: admin
        ? { first: invitation === null, note: inviteNote(m.name, m.color) }
        : null,
    };
  });

  const others = withAccount.filter((m) => m.id !== mine.id);
  let state: NestState = "full";
  if (members.data.length === 1) state = "alone";
  else if (
    members.data.length === 2 &&
    withAccount.length === 2 &&
    others[0] !== undefined
  ) {
    state = "couple";
  }

  return {
    nestName: frame.nestName,
    admin,
    state,
    people,
    invites,
    pets: pets.map(toRow),
    barLine: barLine({
      state,
      nestName: frame.nestName,
      me: mine.name,
      other: others[0]?.name ?? null,
      people: withAccount.length + children.length,
      animals: pets.length,
      invites: invited.length,
    }),
    full: members.data.length >= MAX_HOUSEHOLD_MEMBERS,
    proposals: hasAppRoute(PROPOSALS_ROUTE),
    taken: members.data.map((m) => ({
      color: m.color as MemberColorCode,
      by: m.name,
    })),
  };
}
