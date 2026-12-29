import type { ChoosableColor } from "@/components/ui/ColorChoice/ColorChoice";
import { calendarDaysUntil, formatTime } from "@/lib/datetime";
import { capitalize, t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { colorGender, colorWithArticle } from "@/lib/member-colors";

/** Pure texts of the invitation pages (A22 #555). Nothing here touches the network. */

/** First line of the claim: «Marco ti aspetta» / «Ti aspettano». */
export function claimLead(inviterName: string | null): string {
  return inviterName
    ? t(it.invito.awaits, { name: inviterName })
    : it.invito.awaitsUnknown;
}

/** Validity sentence, days counted in Rome. From the last day on it gives the time. */
export function expiryLead(expiresAt: string, now: Date = new Date()): string {
  const days = calendarDaysUntil(expiresAt, now);
  if (days >= 2) return t(it.invito.validDays, { days });
  const time = formatTime(expiresAt);
  return t(days === 1 ? it.invito.validTomorrow : it.invito.validToday, {
    time,
  });
}

/** Message as saved, with line breaks turned into spaces. */
export function oneLine(message: string): string {
  return message.replace(/\s*[\r\n]+\s*/g, " ").trim();
}

/** Line under «Scegli il tuo colore»: it names the colour the inviter gave. */
export function colorPicked(
  inviterName: string | null,
  color: ChoosableColor,
): string {
  const texts = it.invito.color;
  const f = colorGender(color) === "f";
  const values = { color: colorWithArticle(color) };
  if (!inviterName) {
    return t(f ? texts.pickedUnknownFeminine : texts.pickedUnknown, values);
  }
  return t(f ? texts.pickedFeminine : texts.picked, {
    ...values,
    name: inviterName,
  });
}

/** The colour of the invitation already belongs to someone else on opening. */
export function colorAlreadyTaken(color: ChoosableColor): string {
  return t(it.invito.color.alreadyTaken, {
    color: capitalize(colorWithArticle(color)),
  });
}
