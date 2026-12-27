import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import { brandText } from "@/lib/brand";
import { withPendingInfo } from "@/lib/casa-info";
import { plural, t } from "@/lib/i18n";
import { DEFAULT_LOCALE, LOCALE_TAGS } from "@/lib/i18n/config";
import { it } from "./messages/it";

/** A thing on the shopping list, as the page shows it. */
export type ShoppingItem = {
  /** Stable React key: the server id, or the temporary id for a new item */
  key: string;
  /** Server id (a temporary `tmp-` id until the insert is confirmed) */
  id: string;
  name: string;
  quantity: string | null;
  /** null = still to buy */
  checkedAt: string | null;
  createdAt: string;
  authorId: string | null;
  /** Who takes care of it, in the order they were added (may be empty) */
  assigneeIds: string[];
};

export type ShoppingMember = {
  id: string;
  name: string;
  color: MemberColor;
  kind: "adult" | "child" | "pet";
};

/** Below this many things to buy, "Le più comuni" is shown (#43 point 19). */
export const FEW_THINGS_LIMIT = 3;

/** Comparison key for duplicates: same cleaning as the quick field, no case. */
export function nameKey(name: string): string {
  return name
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase(LOCALE_TAGS[DEFAULT_LOCALE]);
}

function timeValue(value: string | null): number {
  const parsed = value ? Date.parse(value) : 0;
  return Number.isNaN(parsed) ? 0 : parsed;
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareTime(a: string | null, b: string | null): number {
  return timeValue(a) - timeValue(b) || compareStrings(a ?? "", b ?? "");
}

/** "Da prendere": oldest first. */
export function byCreation(a: ShoppingItem, b: ShoppingItem): number {
  return compareTime(a.createdAt, b.createdAt) || compareStrings(a.id, b.id);
}

/** "Presi": last taken first. */
export function byLastTaken(a: ShoppingItem, b: ShoppingItem): number {
  return compareTime(b.checkedAt, a.checkedAt) || compareStrings(a.id, b.id);
}

/**
 * The field takes one or more things divided by commas: every piece is
 * cleaned, the empty ones are dropped, order is kept.
 */
export function splitQuickNames(text: string): string[] {
  return text
    .split(",")
    .map((piece) => piece.replace(/\s+/g, " ").trim())
    .filter((piece) => piece !== "");
}

/** The line under a row: quantity, «preso da te» and the wait for the network. */
export function itemInfo(
  item: Pick<ShoppingItem, "quantity" | "checkedAt">,
  pending: boolean,
): string | undefined {
  const parts: string[] = [];
  if (item.quantity) parts.push(item.quantity);
  if (pending && item.checkedAt !== null) {
    parts.push(parts.length > 0 ? it.pending.takenInline : it.pending.taken);
  }
  return withPendingInfo(parts.join(" · "), pending);
}

/** «5 cose: le 3 da prendere e le 2 prese.» and its shorter forms. */
export function clearAllLine(toTake: number, taken: number): string {
  const total = toTake + taken;
  if (taken === 0) return plural(it.clear.allOnlyToTake, total);
  if (toTake === 0) return plural(it.clear.allOnlyTaken, total);
  return t(it.clear.allLine, {
    total,
    toTake: plural(it.clear.allLineToTake, toTake),
    taken: plural(it.clear.allLineTaken, taken),
  });
}

/** The text of the confirmation: the first sentence depends on the numbers. */
export function confirmText(toTake: number, taken: number): string {
  const total = toTake + taken;
  let first: string;
  if (total === 1) {
    first = toTake === 1 ? it.confirm.one.toTake : it.confirm.one.taken;
  } else if (toTake === 0) {
    first = t(it.confirm.allTaken, { total });
  } else if (taken === 0) {
    first = t(it.confirm.allToTake, { total });
  } else if (toTake === 1) {
    first = t(it.confirm.oneToTake, { total });
  } else {
    first = t(it.confirm.some, { total, toTake });
  }
  return `${first}${brandText(it.confirm.end)}`;
}
