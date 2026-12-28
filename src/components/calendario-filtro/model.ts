import { formatNumber, plural, t } from "@/lib/i18n";
import { it } from "./messages/it";

/**
 * Pure rules of the people filter of the calendar (#537, §2.1 and §6). The
 * filter is a list of ids; an empty list is «Tutti». No reading, no clock.
 */

export type FilterMode = "elenco" | "corsie";

/**
 * How the day is seen (#538): `auto` lets the number of people decide, the
 * other two are the choice of the person (`insieme` is one column, `colonne`
 * one for each person).
 */
export type DayView = "auto" | "insieme" | "colonne";

export type FilterMember = { id: string; name: string };

/** The people of the filter that are still in the Nest, in the order of the Nest. */
export function effectiveChosen(
  chosen: readonly string[],
  rosterIds: readonly string[],
): string[] {
  const set = new Set(chosen);
  const kept = rosterIds.filter((id) => set.has(id));
  // Everybody chosen one by one is «Tutti».
  return kept.length === rosterIds.length ? [] : kept;
}

/**
 * The filter after a tap on a person: with «Tutti» the tap chooses only that
 * person; with a filter it adds or removes them. Nobody, or everybody, is
 * «Tutti» (an empty list).
 */
export function toggleChosen(
  chosen: readonly string[],
  id: string,
  rosterIds: readonly string[],
): string[] {
  const current = effectiveChosen(chosen, rosterIds);
  if (current.length === 0) return [id];
  const next = current.includes(id)
    ? current.filter((value) => value !== id)
    : [...current, id];
  return effectiveChosen(next, rosterIds);
}

/**
 * The filter after a tick in «Chi vedo» (A4c, #671): with «Tutti» every row is
 * ticked, so the tick takes that person away. Nobody, or everybody, is «Tutti».
 */
export function checkChosen(
  chosen: readonly string[],
  id: string,
  rosterIds: readonly string[],
): string[] {
  const current = effectiveChosen(chosen, rosterIds);
  const ticked = current.length === 0 ? [...rosterIds] : current;
  const next = ticked.includes(id)
    ? ticked.filter((value) => value !== id)
    : [...ticked, id];
  return effectiveChosen(next, rosterIds);
}

/** A number in words from 2 to 12, in digits after. */
export function numberInWords(count: number): string {
  const words = it.words as Record<string, string>;
  return words[`n${count}`] ?? formatNumber(count);
}

/** `Tutti e sei`, `Solo Laura`, `Tu e Laura`, `In quattro` (§2.1). */
export function describeWho(
  members: readonly FilterMember[],
  chosenIds: readonly string[],
  meId: string | null,
): string {
  if (chosenIds.length === 0) {
    return members.length <= 1
      ? it.onlyYou
      : t(it.everyoneOf, { n: numberInWords(members.length) });
  }
  const people = members.filter((member) => chosenIds.includes(member.id));
  const me = people.find((member) => member.id === meId);
  const others = people.filter((member) => member.id !== meId);
  const names = others.map((member) => member.name);
  if (people.length === 1) {
    return me ? it.onlyYou : t(it.only, { name: names[0] ?? "" });
  }
  if (people.length === 2) {
    return me
      ? t(it.twoWithYou, { name: names[0] ?? "" })
      : t(it.two, { first: names[0] ?? "", second: names[1] ?? "" });
  }
  if (people.length === 3) {
    return me
      ? t(it.threeWithYou, { first: names[0] ?? "", second: names[1] ?? "" })
      : t(it.three, {
          first: names[0] ?? "",
          second: names[1] ?? "",
          third: names[2] ?? "",
        });
  }
  return t(it.many, { n: numberInWords(people.length) });
}

const MODE_TEXT = {
  elenco: it.modeList,
  corsie: it.modeLanes,
  insieme: it.modeTogether,
  colonne: it.modeColumns,
} as const;

/** The line under the filter: `Tutti e sei, in elenco`, `Tu e Laura, a colonne`. */
export function describeFilter(
  members: readonly FilterMember[],
  chosenIds: readonly string[],
  meId: string | null,
  mode: FilterMode | Exclude<DayView, "auto">,
): string {
  return t(it.description, {
    who: describeWho(members, chosenIds, meId),
    mode: MODE_TEXT[mode],
  });
}

/** `te`, `Miele`, `tutti e due`, `tutti e quattro`: the title of the free week. */
export function describeWhoForTitle(
  members: readonly FilterMember[],
  chosenIds: readonly string[],
  meId: string | null,
): string {
  const people = members.filter((member) => chosenIds.includes(member.id));
  if (people.length === 1) {
    return people[0]?.id === meId ? it.shortMe : (people[0]?.name ?? "");
  }
  if (people.length === 2) return it.shortBoth;
  return t(it.shortEveryone, { n: numberInWords(people.length) });
}

/** `te`, `te e Laura`, `te, Laura e Sofia`, `Miele`: the text of the free week. */
export function describeWhoForText(
  members: readonly FilterMember[],
  chosenIds: readonly string[],
  meId: string | null,
): string {
  const people = members.filter((member) => chosenIds.includes(member.id));
  const me = people.find((member) => member.id === meId);
  const names = people
    .filter((member) => member.id !== meId)
    .map((member) => member.name);
  if (people.length === 1) return me ? it.shortMe : (names[0] ?? "");
  if (people.length === 2) {
    return me
      ? t(it.shortWithMe, { name: names[0] ?? "" })
      : t(it.two, { first: names[0] ?? "", second: names[1] ?? "" });
  }
  if (people.length === 3) {
    return me
      ? t(it.shortThreeWithMe, {
          first: names[0] ?? "",
          second: names[1] ?? "",
        })
      : t(it.three, {
          first: names[0] ?? "",
          second: names[1] ?? "",
          third: names[2] ?? "",
        });
  }
  return t(it.shortEveryone, { n: numberInWords(people.length) });
}

/** `1 impegno`, `14 impegni`. */
export function formatOthersCount(count: number): string {
  return plural(it.othersCount, count);
}
