import { brandText, messages } from "@/lib/brand";
import { calendarDaysUntil, dayAndMonth, formatTime } from "@/lib/datetime";
import { plural } from "@/lib/i18n";

/*
 * The clock phrases of «Calendari collegati» (#545 §4), always in Europe/Rome
 * and with the functions of `src/lib/datetime.ts`.
 */

const texts = messages.calendariCollegati;
const MINUTE = 60_000;

/** `oggi alle 15:48`, `ieri alle 15:48`, `il 18 ottobre alle 15:48`. */
export function atText(value: string, now: Date): string {
  const days = calendarDaysUntil(value, now);
  const time = formatTime(value);
  if (days === 0) return brandText(texts.todayAt, { time });
  if (days === -1) return brandText(texts.yesterdayAt, { time });
  return brandText(texts.dateAt, { date: dayAndMonth(value, now), time });
}

/** `dalle 13:10`, `da ieri alle 13:10`, `dal 19 ottobre alle 13:10`. */
export function sinceText(value: string, now: Date): string {
  const days = calendarDaysUntil(value, now);
  const time = formatTime(value);
  if (days === 0) return brandText(texts.sinceToday, { time });
  if (days === -1) return brandText(texts.sinceYesterday, { time });
  return brandText(texts.sinceDate, { date: dayAndMonth(value, now), time });
}

/** `alle 13:10` when it was today, otherwise like `atText`. */
export function updatedText(value: string, now: Date): string {
  return calendarDaysUntil(value, now) === 0
    ? brandText(texts.sinceTodayShort, { time: formatTime(value) })
    : atText(value, now);
}

/** `aggiornato adesso`, `aggiornato 3 minuti fa`, `aggiornato ieri alle 14:20`. */
export function updatedAgo(value: string | null, now: Date): string {
  if (!value) return texts.neverUpdated;
  const minutes = Math.floor((now.getTime() - Date.parse(value)) / MINUTE);
  if (minutes < 1) return texts.updatedNow;
  if (minutes < 60) return plural(texts.updatedMinutes, minutes);
  return brandText(texts.updatedAt, { when: atText(value, now) });
}
