"use server";

import { MEMBER_COLORS } from "@/components/ui/Avatar/Avatar";
import type {
  MemberSaveResult,
  MemberValues,
} from "@/components/ui/MemberSheet/MemberSheet";
import { toDateFieldValue } from "@/lib/datetime";
import { isHouseholdFullError } from "@/lib/household-limits";
import { failureOf } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

const MAX_NAME = 40;
const KINDS = ["adult", "child", "pet"] as const;
const SPECIES = ["dog", "cat", "other"] as const;
const COLOR_KEY = "household_members_household_color_key";

/** Reads what the browser sent and keeps only the allowed values. */
function parse(input: unknown): MemberValues | null {
  if (typeof input !== "object" || input === null) return null;
  const { name, kind, birthDate, color } = input as Record<string, unknown>;
  if (typeof name !== "string") return null;
  const trimmed = name.trim();
  const length = Array.from(trimmed).length;
  if (length < 1 || length > MAX_NAME) return null;
  if (!KINDS.some((k) => k === kind)) return null;
  // "insieme" is not a colour a person can have.
  if (color === "insieme" || !MEMBER_COLORS.some((c) => c === color)) {
    return null;
  }
  let date: string | null = null;
  if (birthDate !== null && birthDate !== undefined) {
    // Adults have no birth date (the database forbids it); never in the future.
    if (kind === "adult") return null;
    if (typeof birthDate !== "string") return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
    // Round trip: "2026-02-31" parses but is not a real day.
    const parsed = new Date(`${birthDate}T00:00:00Z`);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== birthDate
    ) {
      return null;
    }
    if (birthDate > toDateFieldValue(new Date())) return null;
    date = birthDate;
  }
  return {
    name: trimmed,
    kind: kind as MemberValues["kind"],
    birthDate: date,
    color: color as MemberValues["color"],
  };
}

type DbError = { code?: string | null; message?: string | null } | null;

/** Maps a database error to what the sheet shows. Never passes the message on. */
function refused(
  error: NonNullable<DbError>,
  status: number,
): MemberSaveResult {
  if (isHouseholdFullError(error)) return { ok: false, reason: "full" };
  if (error.code === "23505" && error.message?.includes(COLOR_KEY)) {
    return { ok: false, reason: "color-taken" };
  }
  return { ok: false, reason: failureOf(status) };
}

/**
 * Adds a child or a pet, with the species of the pet. The database decides the
 * Nest from the session (`add_household_member`).
 */
export async function addChildOrPet(input: unknown): Promise<MemberSaveResult> {
  const values = parse(input);
  if (!values || values.kind === "adult") {
    return { ok: false, reason: "server" };
  }
  const raw = (input as Record<string, unknown>).species;
  const species =
    values.kind === "pet" ? SPECIES.find((one) => one === raw) : undefined;
  try {
    const supabase = await createClient();
    const { error, status } = await supabase.rpc("add_household_member", {
      p_name: values.name,
      p_kind: values.kind,
      p_color: values.color,
      ...(values.birthDate ? { p_birth_date: values.birthDate } : {}),
      ...(species ? { p_species: species } : {}),
    });
    if (error) return refused(error, status);
  } catch {
    return { ok: false, reason: "network" };
  }
  return { ok: true };
}

/**
 * Adds a person or a pet to the Nest of whoever is signed in. The browser
 * sends only name, role, birth date and colour: the Nest is decided here.
 * Row-level security lets only the Nest's members write to it.
 */
export async function addMember(input: unknown): Promise<MemberSaveResult> {
  const values = parse(input);
  if (!values) return { ok: false, reason: "server" };
  try {
    const supabase = await createClient();
    const household = await supabase.rpc("current_household_id");
    if (household.error) return refused(household.error, household.status);
    if (!household.data) return { ok: false, reason: "server" };

    const { error, status } = await supabase.from("household_members").insert({
      household_id: household.data,
      kind: values.kind,
      name: values.name,
      color: values.color,
      birth_date: values.birthDate,
    });
    if (error) return refused(error, status);
  } catch {
    return { ok: false, reason: "network" };
  }
  return { ok: true };
}

/**
 * Changes name, colour and birth date of a member of the Nest. The role
 * cannot change (the database forbids it), so it is not even read.
 */
export async function updateMember(
  id: unknown,
  input: unknown,
): Promise<MemberSaveResult> {
  const values = parse(input);
  if (!values || typeof id !== "string") return { ok: false, reason: "server" };
  try {
    const supabase = await createClient();
    const { error, count, status } = await supabase
      .from("household_members")
      .update(
        {
          name: values.name,
          color: values.color,
          birth_date: values.birthDate,
        },
        { count: "exact" },
      )
      .eq("id", id);
    if (error) return refused(error, status);
    // Zero rows: not a member of this Nest, or already gone.
    if (!count) return { ok: false, reason: "server" };
  } catch {
    return { ok: false, reason: "network" };
  }
  return { ok: true };
}
