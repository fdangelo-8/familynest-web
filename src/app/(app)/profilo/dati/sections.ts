import { toDateFieldValue, toTimeFieldValue } from "@/lib/datetime";
import { DOCUMENT_TOPIC_LABELS } from "@/lib/documents";
import { EXPENSE_CATEGORY_LABELS } from "@/lib/expenses";
import type { Database } from "@/types/database";

/*
 * Pieces of the file «I tuoi dati» (#38) that are built from rows already read
 * (#764 documents, #771 expenses): the filters, the fields, the order and the
 * labels. No `server-only` and no database here, so a test can call them. The
 * reading stays in `build.ts`, which gives up the whole file when a reading
 * fails: a section returns `null` for a result with an error.
 */

type Tables = Database["public"]["Tables"];

/** What a query gives back: the rows, or an error. */
export type ReadResult<Row> = { data: Row[] | null; error: unknown };

/** Rome date and time with the offset: `2026-11-04T15:52:00+01:00`. */
export function romeDateTime(value: string): string {
  const instant = new Date(value);
  const date = toDateFieldValue(instant);
  const time = toTimeFieldValue(instant);
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const real = Math.floor(instant.getTime() / 60000) * 60000;
  const offset = Math.round((wall - real) / 60000);
  const sign = offset < 0 ? "-" : "+";
  const abs = Math.abs(offset);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${date}T${time}:00${sign}${hh}:${mm}`;
}

/** A day written by the database (`2026-11-04`), or a timestamp read as a Rome day. */
export const dayOf = (value: string): string =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : toDateFieldValue(value);

export type DocumentRow = Pick<
  Tables["documents"]["Row"],
  | "title"
  | "topic"
  | "is_private"
  | "mime_type"
  | "size_bytes"
  | "page_count"
  | "created_at"
  | "status"
  | "created_by_member_id"
>;

export type ExpenseRow = Pick<
  Tables["expenses"]["Row"],
  | "spent_on"
  | "amount_cents"
  | "description"
  | "category"
  | "paid_by_member_id"
  | "is_private"
  | "settlement_id"
  | "created_at"
  | "created_by_member_id"
>;

/**
 * `documenti`: only the documents this person wrote and that are ready, «Solo
 * io» included, oldest first. No id, path or address, never the content.
 */
export function documentsSection(
  result: ReadResult<DocumentRow>,
  meId: string,
): Array<Record<string, unknown>> | null {
  if (result.error || !result.data) return null;
  return result.data
    .filter((d) => d.created_by_member_id === meId && d.status === "ready")
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((d) => ({
      nome: d.title,
      argomento: DOCUMENT_TOPIC_LABELS[d.topic],
      solo_io: d.is_private,
      tipo: d.mime_type === "application/pdf" ? "PDF" : "immagine",
      dimensione_byte: d.size_bytes,
      pagine: d.page_count,
      caricato_il: romeDateTime(d.created_at),
    }));
}

/**
 * `spese`: only the expenses this person wrote, by day and then by the time
 * they were written. No id, no balances, no transfers, no shares: those hold
 * other adults' names and amounts. `nameOf` gives the name of a member of the
 * Nest, or `null` (the payer who left stays `null`).
 */
export function expensesSection(
  result: ReadResult<ExpenseRow>,
  meId: string,
  nameOf: (id: string | null) => string | null,
): Array<Record<string, unknown>> | null {
  if (result.error || !result.data) return null;
  return result.data
    .filter((x) => x.created_by_member_id === meId)
    .sort(
      (a, b) =>
        a.spent_on.localeCompare(b.spent_on) ||
        Date.parse(a.created_at) - Date.parse(b.created_at),
    )
    .map((x) => ({
      giorno: dayOf(x.spent_on),
      importo_euro: x.amount_cents / 100,
      per_che_cosa: x.description,
      categoria: EXPENSE_CATEGORY_LABELS[x.category],
      chi_ha_pagato: nameOf(x.paid_by_member_id),
      solo_io: x.is_private,
      saldata: x.settlement_id !== null,
      scritta_il: romeDateTime(x.created_at),
    }));
}
