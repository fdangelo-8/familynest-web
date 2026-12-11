"use server";

import { MEMBER_COLORS } from "@/components/ui/Avatar/Avatar";
import type { ChoosableColor } from "@/components/ui/ColorChoice/ColorChoice";
import { failureOf } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

// Not imported from ColorChoice ("use client"): on the server that would be a
// client reference, not an array.
const isChoosable = (color: unknown): color is ChoosableColor =>
  typeof color === "string" &&
  color !== "insieme" &&
  (MEMBER_COLORS as ReadonlyArray<string>).includes(color);

export type Failure = "network" | "server";

export type ActionResult = { ok: true } | { ok: false; reason: Failure };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/*
 * The actions receive only the id of the member (and, for the role, the new
 * value). The Nest is decided by the database from the user's own session
 * (RLS), never by the browser, and the administrative client is never used.
 */

/** Gives or takes away the role «Organizza». */
export async function setAdmin(
  memberId: string,
  isAdmin: boolean,
): Promise<ActionResult> {
  if (
    typeof memberId !== "string" ||
    !UUID.test(memberId) ||
    typeof isAdmin !== "boolean"
  ) {
    return { ok: false, reason: "server" };
  }
  try {
    const supabase = await createClient();
    const update = await supabase
      .from("household_members")
      .update({ is_admin: isAdmin })
      .eq("id", memberId);
    if (update.error) return { ok: false, reason: failureOf(update.status) };

    // A refused update (not an administrator) touches no row and gives no
    // error: the value is read again to be sure.
    const reread = await supabase
      .from("household_members")
      .select("is_admin")
      .eq("id", memberId)
      .maybeSingle();
    if (reread.error) return { ok: false, reason: failureOf(reread.status) };
    if (!reread.data || reread.data.is_admin !== isAdmin) {
      return { ok: false, reason: "server" };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type UpdateMemberValues = {
  name: string;
  color: ChoosableColor;
  /** `YYYY-MM-DD` or `null`; only pets keep one */
  birthDate: string | null;
};

export type UpdateMemberResult =
  { ok: true } | { ok: false; reason: Failure | "color-taken" | "gone" };

// Same limit as NAME_MAX_LENGTH in MemberSheet (a "use client" module: a server
// action gets only a reference from it, not the number).
const NAME_MAX_LENGTH = 40;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Changes name, colour and (pets) birth date. The role (`kind`) never changes.
 * `gone`: the member is not there any more (removed by someone else).
 */
export async function updateMember(
  memberId: string,
  values: UpdateMemberValues,
): Promise<UpdateMemberResult> {
  const name = typeof values?.name === "string" ? values.name.trim() : "";
  if (
    typeof memberId !== "string" ||
    !UUID.test(memberId) ||
    !name ||
    name.length > NAME_MAX_LENGTH ||
    !isChoosable(values.color) ||
    !(
      values.birthDate === null ||
      (typeof values.birthDate === "string" && DATE_ONLY.test(values.birthDate))
    )
  ) {
    return { ok: false, reason: "server" };
  }
  try {
    const supabase = await createClient();
    // Only pets can be changed here.
    const target = await supabase
      .from("household_members")
      .select("kind")
      .eq("id", memberId)
      .maybeSingle();
    if (target.error) return { ok: false, reason: failureOf(target.status) };
    if (!target.data) return { ok: false, reason: "gone" };
    if (target.data.kind !== "pet") return { ok: false, reason: "server" };
    const update = await supabase
      .from("household_members")
      .update({
        name,
        color: values.color,
        birth_date: values.birthDate,
      })
      .eq("id", memberId);
    if (update.error) {
      if (
        update.error.code === "23505" &&
        update.error.message.includes("color")
      ) {
        return { ok: false, reason: "color-taken" };
      }
      return { ok: false, reason: failureOf(update.status) };
    }

    // A refused update touches no row and gives no error, and so does a
    // member who is gone: the row is read again (separate query).
    const reread = await supabase
      .from("household_members")
      .select("name, color, birth_date")
      .eq("id", memberId)
      .maybeSingle();
    if (reread.error) return { ok: false, reason: failureOf(reread.status) };
    if (!reread.data) return { ok: false, reason: "gone" };
    if (
      reread.data.name !== name ||
      reread.data.color !== values.color ||
      reread.data.birth_date !== values.birthDate
    ) {
      return { ok: false, reason: "server" };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** Takes the member out of the Nest. Already gone counts as done. */
export async function removeMember(memberId: string): Promise<ActionResult> {
  if (typeof memberId !== "string" || !UUID.test(memberId)) {
    return { ok: false, reason: "server" };
  }
  try {
    const supabase = await createClient();
    const removed = await supabase
      .from("household_members")
      .delete()
      .eq("id", memberId);
    if (removed.error) return { ok: false, reason: failureOf(removed.status) };

    // A refused delete (not an administrator) touches no row and gives no error.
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
