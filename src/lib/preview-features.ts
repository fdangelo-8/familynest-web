/**
 * Funzioni in anteprima (B6 #565, DB-7 #516): which features are in trial for
 * the Nest of the reader, and the answer to «Com'è andata la prova».
 *
 * - `isPreviewActive` reads `list_active_preview_features()` and says
 *   `active` (name, end day, answer of the reader), `inactive` or `error`.
 *   It never throws and never logs.
 * - `answerPreview` calls `answer_preview(p_feature_key, p_answer)`.
 * - Network or server is decided from the `status` of the answer
 *   (`failureOf`), never from the `code` (LEZIONI).
 * - Nothing here returns the name of a person or of a Nest: only the name of
 *   the feature, its end day and the answer of whoever reads.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { failureOf, type NotificationFailure } from "@/lib/notifications";
import type { Database } from "@/types/database";

/** The two answers of «Com'è andata la prova». */
export type PreviewAnswer = Database["public"]["Enums"]["preview_answer"];

export type PreviewStatus =
  | {
      state: "active";
      name: string;
      /** Last day of the trial, as `YYYY-MM-DD` */
      endsOn: string;
      /** Answer of the reader; `null` when none yet */
      answer: PreviewAnswer | null;
    }
  | { state: "inactive" }
  | { state: "error"; reason: NotificationFailure };

export type AnswerPreviewResult =
  { ok: true } | { ok: false; reason: NotificationFailure };

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

function toAnswer(value: unknown): PreviewAnswer | null {
  return value === "ok" || value === "problem" ? value : null;
}

/** Whether the feature `key` is in preview for the Nest of the reader. */
export async function isPreviewActive(
  key: string,
  client?: SupabaseClient<Database>,
): Promise<PreviewStatus> {
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error, status } = await supabase.rpc(
      "list_active_preview_features",
    );
    if (error) return { state: "error", reason: failureOf(status) };
    if (!Array.isArray(data)) return { state: "error", reason: "server" };
    const row = data.find((item) => item.key === key);
    if (!row) return { state: "inactive" };
    if (
      typeof row.name !== "string" ||
      typeof row.ends_on !== "string" ||
      !DAY_KEY.test(row.ends_on)
    ) {
      return { state: "error", reason: "server" };
    }
    return {
      state: "active",
      name: row.name,
      endsOn: row.ends_on,
      answer: toAnswer(row.my_answer),
    };
  } catch {
    return { state: "error", reason: "network" };
  }
}

/** Saves the answer of the reader; a key that is not active gives `ok: false`. */
export async function answerPreview(
  key: string,
  answer: PreviewAnswer,
  client?: SupabaseClient<Database>,
): Promise<AnswerPreviewResult> {
  try {
    const supabase = client ?? createBrowserClient();
    const { error, status } = await supabase.rpc("answer_preview", {
      p_feature_key: key,
      p_answer: answer,
    });
    if (error) return { ok: false, reason: failureOf(status) };
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}
