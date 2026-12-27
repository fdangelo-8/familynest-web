"use server";

import { MEMBER_COLOR_CODES } from "@/lib/member-colors";
import { isHouseholdFullError } from "@/lib/household-limits";
import { MEMBER_NAME_MAX_LENGTH } from "@/lib/member-texts";
import { failureOf } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

/*
 * The browser sends only ids, names and colours. The Nest is decided by the
 * database from the user's own session (RLS and the functions), never by the
 * browser, and the administrative client is never used. Names and tokens are
 * never written in logs or errors.
 */

export type InviteFailure = "network" | "server" | "full" | "color-taken";

export type InviteAdultResult =
  { ok: true; memberId: string } | { ok: false; reason: InviteFailure };

export type PrepareResult =
  { ok: true; token: string } | { ok: false; reason: "network" | "server" };

export type PlainResult =
  { ok: true } | { ok: false; reason: "network" | "server" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ChosenColor = (typeof MEMBER_COLOR_CODES)[number];

const asColor = (value: unknown): ChosenColor | null =>
  MEMBER_COLOR_CODES.find((code) => code === value) ?? null;

/** Spaces at the ends and doubled spaces taken away. */
const cleanName = (value: unknown): string =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

/** Creates the adult and the invitation in one step (`invite_adult`). */
export async function inviteAdult(
  name: string,
  color: string,
): Promise<InviteAdultResult> {
  const clean = cleanName(name);
  const chosen = asColor(color);
  if (!clean || clean.length > MEMBER_NAME_MAX_LENGTH || !chosen) {
    return { ok: false, reason: "server" };
  }
  try {
    const supabase = await createClient();
    const { data, error, status } = await supabase.rpc("invite_adult", {
      p_name: clean,
      p_color: chosen,
    });
    if (error) {
      if (error.code === "23505") return { ok: false, reason: "color-taken" };
      if (isHouseholdFullError(error)) return { ok: false, reason: "full" };
      return { ok: false, reason: failureOf(status) };
    }
    if (typeof data !== "string") return { ok: false, reason: "server" };
    return { ok: true, memberId: data };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/**
 * The link of an invited adult, for who organizes. A valid invitation gives
 * the same token and the same expiry; an expired one is renewed first
 * (`renew_invitation`, a new token for 7 days); a person without any
 * invitation gets one. The token travels only in this answer.
 */
export async function prepareInvitation(
  memberId: string,
): Promise<PrepareResult> {
  if (typeof memberId !== "string" || !UUID.test(memberId)) {
    return { ok: false, reason: "server" };
  }
  try {
    const supabase = await createClient();
    const readPending = () =>
      supabase
        .from("invitations")
        .select("token, expires_at")
        .eq("member_id", memberId)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    const found = await readPending();
    if (found.error) return { ok: false, reason: failureOf(found.status) };
    if (found.data && Date.parse(found.data.expires_at) > Date.now()) {
      return { ok: true, token: found.data.token };
    }

    if (found.data) {
      const renewed = await supabase.rpc("renew_invitation", {
        p_member_id: memberId,
      });
      if (renewed.error) {
        return { ok: false, reason: failureOf(renewed.status) };
      }
    } else {
      // An adult added with the old form has no invitation yet: the person
      // must be an adult without account of this Nest, the database checks it.
      const member = await supabase
        .from("household_members")
        .select("household_id, kind, user_id")
        .eq("id", memberId)
        .maybeSingle();
      if (member.error) return { ok: false, reason: failureOf(member.status) };
      if (!member.data || member.data.kind !== "adult" || member.data.user_id) {
        return { ok: false, reason: "server" };
      }
      const created = await supabase.from("invitations").insert({
        household_id: member.data.household_id,
        member_id: memberId,
      });
      // 23505: another tab created it first, read that one.
      if (created.error && created.error.code !== "23505") {
        return { ok: false, reason: failureOf(created.status) };
      }
    }

    const reread = await readPending();
    if (reread.error) return { ok: false, reason: failureOf(reread.status) };
    if (!reread.data) return { ok: false, reason: "server" };
    return { ok: true, token: reread.data.token };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** Takes the invited adult away: the row goes and the invitation with it. */
export async function cancelInvitation(memberId: string): Promise<PlainResult> {
  if (typeof memberId !== "string" || !UUID.test(memberId)) {
    return { ok: false, reason: "server" };
  }
  try {
    const supabase = await createClient();
    // Only an adult who has not entered yet: never a real member.
    const member = await supabase
      .from("household_members")
      .select("kind, user_id")
      .eq("id", memberId)
      .maybeSingle();
    if (member.error) return { ok: false, reason: failureOf(member.status) };
    if (!member.data) return { ok: true };
    if (member.data.kind !== "adult" || member.data.user_id !== null) {
      return { ok: false, reason: "server" };
    }
    const removed = await supabase
      .from("household_members")
      .delete()
      .eq("id", memberId);
    if (removed.error) return { ok: false, reason: failureOf(removed.status) };

    // A refused delete touches no row and gives no error: read again.
    const reread = await supabase
      .from("household_members")
      .select("id")
      .eq("id", memberId)
      .maybeSingle();
    if (reread.error) return { ok: false, reason: failureOf(reread.status) };
    return reread.data ? { ok: false, reason: "server" } : { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type AddMemberFailure = "network" | "server" | "full" | "color-taken";

export type AddMemberActionResult =
  { ok: true } | { ok: false; reason: AddMemberFailure };

const SPECIES = ["dog", "cat", "other"] as const;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Adds a child or a pet (`add_household_member`); never an adult. */
export async function addChildOrPet(values: {
  kind: string;
  name: string;
  color: string;
  birthDate: string | null;
  species: string | null;
}): Promise<AddMemberActionResult> {
  const name = cleanName(values?.name);
  const color = asColor(values?.color);
  const kind =
    values?.kind === "child" || values?.kind === "pet" ? values.kind : null;
  const birthDate =
    kind === "child" &&
    typeof values.birthDate === "string" &&
    DATE_ONLY.test(values.birthDate)
      ? values.birthDate
      : undefined;
  const species =
    kind === "pet" ? SPECIES.find((s) => s === values.species) : undefined;
  if (!name || name.length > MEMBER_NAME_MAX_LENGTH || !color || !kind) {
    return { ok: false, reason: "server" };
  }
  try {
    const supabase = await createClient();
    const { error, status } = await supabase.rpc("add_household_member", {
      p_name: name,
      p_kind: kind,
      p_color: color,
      ...(birthDate ? { p_birth_date: birthDate } : {}),
      ...(species ? { p_species: species } : {}),
    });
    if (!error) return { ok: true };
    if (error.code === "23505") return { ok: false, reason: "color-taken" };
    if (isHouseholdFullError(error)) return { ok: false, reason: "full" };
    return { ok: false, reason: failureOf(status) };
  } catch {
    return { ok: false, reason: "network" };
  }
}
