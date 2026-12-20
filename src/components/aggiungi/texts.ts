import { brandText } from "../../lib/brand";
import { isValidDayKey } from "../../lib/datetime";
import { formatList, t } from "../../lib/i18n";
import type { AddType } from "./detect-type";
import { it } from "./messages/it";
import {
  SHOPPING_NAME_MAX,
  SHOPPING_QUANTITY_MAX,
  type ShoppingEntry,
} from "./parse-list";

/** Texts and small rules of Spesa, Da fare and Scadenza (issue #22, specifica §8). */

const text = it.things;

export const TODO_TITLE_MAX_LENGTH = 80;

/** Text of the field when it is empty, by type (proposal P1 of the #113). */
export function placeholderOf(type: AddType): string {
  if (type === "spesa") return text.placeholderShopping;
  if (type === "scadenza") return text.placeholderDeadline;
  return text.placeholderTodo;
}

export const SAVE_FAILED_THING_TEXT = text.saveFailed;
export const DELETE_FAILED_TEXT = text.deleteFailed;
export const GONE_TITLE = text.goneTitle;
export const GONE_TEXT = text.goneText;
export const GONE_ALERT_TEXT = `${text.goneTitle}. ${text.goneText}`;
export const LOAD_FAILED_TEXT = text.loadFailed;

export const UNDO_EDIT_FAILED_TEXT = text.undoEditFailed;
export const UNDO_EDIT_GONE_TEXT = text.undoEditGone;
export const UNDO_SHOPPING_FAILED_TEXT = text.undoShoppingFailed;
export const UNDO_TODO_FAILED_TEXT = text.undoTodoFailed;
export const UNDO_DEADLINE_FAILED_TEXT = text.undoDeadlineFailed;

function length(value: string): number {
  return [...value].length;
}

/** Message under the field for Spesa, or null when it can be saved. */
export function validateShopping(
  entries: readonly ShoppingEntry[],
): string | null {
  if (entries.length === 0) {
    return t(text.shoppingMissing, { example: text.shoppingExample });
  }
  const tooLong = entries.some(
    (entry) =>
      length(entry.name) > SHOPPING_NAME_MAX ||
      (entry.quantity !== null &&
        length(entry.quantity) > SHOPPING_QUANTITY_MAX),
  );
  return tooLong
    ? t(text.shoppingTooLong, {
        name: SHOPPING_NAME_MAX,
        quantity: SHOPPING_QUANTITY_MAX,
      })
    : null;
}

/** Messages under the fields when a thing of Spesa is edited (name, then quantity). */
export function validateShoppingEdit(
  name: string,
  quantity: string,
): { name: string | null; quantity: string | null } {
  return {
    name:
      name === ""
        ? text.shoppingNameMissing
        : length(name) > SHOPPING_NAME_MAX
          ? t(text.shoppingNameTooLong, { max: SHOPPING_NAME_MAX })
          : null,
    quantity:
      length(quantity) > SHOPPING_QUANTITY_MAX
        ? t(text.shoppingQuantityTooLong, { max: SHOPPING_QUANTITY_MAX })
        : null,
  };
}

/** Under the name: another thing still to buy has it. */
export function shoppingDuplicateText(name: string): string {
  return t(text.shoppingDuplicate, { name });
}

/** Message under the field for Da fare, or null when it can be saved. */
export function validateTodo(title: string): string | null {
  if (title === "") {
    return t(text.todoMissing, { example: text.todoExample });
  }
  return length(title) > TODO_TITLE_MAX_LENGTH
    ? t(text.titleTooLong, { max: TODO_TITLE_MAX_LENGTH })
    : null;
}

/** Message under the field for Scadenza, or null when it can be saved. */
export function validateDeadline(title: string): string | null {
  if (title === "") {
    return t(text.deadlineMissing, { example: text.deadlineExample });
  }
  return length(title) > TODO_TITLE_MAX_LENGTH
    ? t(text.titleTooLong, { max: TODO_TITLE_MAX_LENGTH })
    : null;
}

/** The last day a date can have (`deadlines_due_date_range`). */
const LAST_DAY = "2100-12-31";

export const DATE_MISSING_TEXT = text.dateMissing;
export const DATE_PAST_TEXT = text.datePast;
export const DATE_TOO_FAR_TEXT = text.dateTooFar;

/**
 * Message under «Data» of Da fare and Scadenza, or null when it can be saved
 * (#333, R7). An empty date is wrong only for a Scadenza; a date not before today
 * and not after 31/12/2100 is checked when it is new or changed (`checkRange`).
 */
export function validateThingDate(args: {
  dueDate: string | null;
  todayKey: string;
  required: boolean;
  checkRange: boolean;
}): string | null {
  const { dueDate, todayKey, required, checkRange } = args;
  if (dueDate === null || dueDate === "") {
    return required ? DATE_MISSING_TEXT : null;
  }
  if (!checkRange) return null;
  // A year with more than four digits is not a day key: it is too far as well.
  if (!isValidDayKey(dueDate) || dueDate > LAST_DAY) return DATE_TOO_FAR_TEXT;
  return dueDate < todayKey ? DATE_PAST_TEXT : null;
}

export function thingsCount(count: number): string {
  return count === 1 ? text.thingOne : t(text.thingMany, { count });
}

/** Text of the main button of Spesa. */
export function shoppingSubmitLabel(args: {
  empty: boolean;
  total: number;
  fresh: number;
}): string {
  const { empty, total, fresh } = args;
  if (empty || total === 0) return text.add;
  if (fresh === 0) return text.allInList;
  return t(text.addThings, { things: thingsCount(fresh) });
}

/**
 * Text of the main button of Da fare: «Dai a Laura e Sofia» names the people
 * other than the author, in the order of the group; with nobody else it is
 * «Aggiungi ai da fare».
 */
export function todoSubmitLabel(args: {
  empty: boolean;
  otherNames: readonly string[];
}): string {
  if (args.empty) return text.add;
  return args.otherNames.length > 0
    ? t(text.giveTo, { names: formatList(args.otherNames) })
    : text.addTodo;
}

export const REMINDERS = [
  { days: 30, label: text.remind30 },
  { days: 7, label: text.remind7 },
  { days: 1, label: text.remind1 },
  { days: 0, label: text.remind0 },
] as const;

export const DEFAULT_REMINDERS: readonly number[] = [30, 7, 1];

/** Consequence shown in the dialog that asks to delete. */
export function deleteConsequence(
  kind: "da-fare" | "scadenza" | "spesa",
  isPrivate: boolean,
): string {
  if (kind === "spesa") return brandText(text.deleteShopping);
  if (kind === "da-fare") {
    return isPrivate ? text.deleteTodoPrivate : brandText(text.deleteTodo);
  }
  return isPrivate
    ? text.deleteDeadlinePrivate
    : brandText(text.deleteDeadline);
}
