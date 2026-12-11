import "server-only";
import { cache } from "react";
import { appearanceFromMode, type Appearance } from "@/lib/appearance";
import {
  toDigestTime,
  toEveningDigestTime,
  type DigestTime,
} from "@/lib/digest";
import { narrowVisibility } from "@/lib/visibility";
import { createClient } from "@/lib/supabase/server";
import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import type { DeliveryMode, NotificationValues } from "./model";

/*
 * Reads of the settings pages. Every read takes only the columns the pages
 * show, with the session of the caller (RLS decides). Any error gives `null`:
 * the page then shows the error with «Riprova», never half a page.
 */

export type MemberKind = "adult" | "child" | "pet";

export type NestMemberRow = {
  id: string;
  kind: MemberKind;
  name: string;
  color: MemberColor;
  isAdmin: boolean;
  /** The member has an account (the account id itself is never read) */
  hasAccount: boolean;
};

export type Members = {
  members: NestMemberRow[];
  /** The caller's own row */
  me: NestMemberRow;
};

/** The Nest members, in the order of the Nest, and the caller among them. */
export const readMembers = cache(async (): Promise<Members | null> => {
  try {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return null;
    const userId = userData.user.id;
    const { data: householdId, error: householdError } = await supabase.rpc(
      "current_household_id",
    );
    if (householdError || !householdId) return null;
    const { data, error } = await supabase
      .from("household_members")
      .select("id, kind, name, color, user_id, is_admin")
      .eq("household_id", householdId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    if (error) return null;
    const members = data.map((row): NestMemberRow => ({
      id: row.id,
      kind: row.kind,
      name: row.name,
      color: row.color,
      isAdmin: row.is_admin,
      hasAccount: row.user_id !== null,
    }));
    const meRow = data.find((row) => row.user_id === userId);
    const me = meRow ? members.find((m) => m.id === meRow.id) : undefined;
    return me ? { members, me } : null;
  } catch {
    return null;
  }
});

/** The caller's notification choices (`get_notification_preferences`). */
export const readNotificationValues = cache(
  async (): Promise<NotificationValues | null> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc(
        "get_notification_preferences",
      );
      if (error || !Array.isArray(data)) return null;
      const row = data[0];
      if (!row) return null;
      return {
        rides: row.rides,
        event_reminders: row.event_reminders,
        assigned_todos: row.assigned_todos,
        deadlines: row.deadlines,
        shopping: row.shopping,
        events: row.events,
        birthdays: row.birthdays,
        gifts: row.gifts,
        quiet_hours: row.quiet_hours,
        hide_content: row.hide_content,
        morning_digest: row.morning_digest,
        digest_events: row.digest_events,
        digest_rides: row.digest_rides,
        digest_deadlines: row.digest_deadlines,
        digest_shopping: row.digest_shopping,
        delivery_mode: row.delivery_mode as DeliveryMode,
        evening_digest_time: toEveningDigestTime(row.evening_digest_time),
      };
    } catch {
      return null;
    }
  },
);

export type ProfileValues = {
  appearance: Appearance;
  morningTime: DigestTime;
  morningDays: number[];
  visibility: "household" | "busy" | "private";
};

/** The caller's own profile: look, morning summary and what a new event starts with. */
export const readProfile = cache(async (): Promise<ProfileValues | null> => {
  try {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return null;
    const { data, error } = await supabase
      .from("profiles")
      .select(
        "appearance, morning_digest_time, morning_digest_weekdays, default_event_visibility",
      )
      .eq("id", userData.user.id)
      .maybeSingle();
    if (error) return null;
    // No profile row yet: the values of the start, like the frame does.
    if (!data) {
      return {
        appearance: "sistema",
        morningTime: toDigestTime(null),
        morningDays: [1, 2, 3, 4, 5],
        visibility: "private",
      };
    }
    return {
      appearance: appearanceFromMode(data.appearance),
      morningTime: toDigestTime(data.morning_digest_time),
      morningDays: [...data.morning_digest_weekdays].sort((a, b) => a - b),
      visibility: narrowVisibility(data.default_event_visibility),
    };
  } catch {
    return null;
  }
});

export type OutsideValues = {
  /** Children with at least one open wishlist link, in the order of the Nest */
  linkChildren: { id: string; name: string }[];
  /** Names of the people with an invitation waiting; `null` for who does not organize */
  invited: string[] | null;
};

/**
 * Links and invitations. Of the links only the list, the expiry and the
 * switch-off are read (never the code); of the invitations only the person,
 * the status and the expiry (never the token). Invitations only for who
 * organizes: the rules of the table do not allow the others.
 */
export const readOutside = cache(
  async (
    members: readonly NestMemberRow[],
    admin: boolean,
  ): Promise<OutsideValues | null> => {
    try {
      const supabase = await createClient();
      const now = new Date().toISOString();
      const links = await supabase
        .from("wishlist_share_links")
        .select("wishlist_id, expires_at, disabled_at")
        .is("disabled_at", null)
        .gt("expires_at", now);
      if (links.error) return null;
      const wishlistIds = [...new Set(links.data.map((l) => l.wishlist_id))];
      const owners = new Set<string>();
      if (wishlistIds.length > 0) {
        const lists = await supabase
          .from("wishlists")
          .select("id, member_id")
          .in("id", wishlistIds);
        if (lists.error) return null;
        for (const list of lists.data) owners.add(list.member_id);
      }
      const linkChildren = members
        .filter((m) => m.kind === "child" && owners.has(m.id))
        .map((m) => ({ id: m.id, name: m.name }));

      let invited: string[] | null = null;
      if (admin) {
        const invitations = await supabase
          .from("invitations")
          .select("member_id, status, expires_at")
          .eq("status", "pending");
        if (invitations.error) return null;
        const waiting = new Set(
          invitations.data
            .filter((i) => new Date(i.expires_at).getTime() > Date.now())
            .map((i) => i.member_id),
        );
        invited = members.filter((m) => waiting.has(m.id)).map((m) => m.name);
      }
      return { linkChildren, invited };
    } catch {
      return null;
    }
  },
);
