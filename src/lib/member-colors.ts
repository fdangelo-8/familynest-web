import type { Database } from "@/types/database";
import { baseMessages, getLocale } from "@/lib/i18n";

/**
 * Codes of the `member_color` enum, in the order every colour choice shows
 * them (#618): Corallo, Glicine, Menta, Blu, Rosa, Azzurro, Sabbia, Ardesia,
 * Ambra, Cannella. It is not the order of the database enum.
 */
export type MemberColorCode = Database["public"]["Enums"]["member_color"];

export const MEMBER_COLOR_CODES = [
  "pomodoro",
  "glicine",
  "salvia",
  "cobalto",
  "peonia",
  "ceruleo",
  "lampone",
  "basilico",
  "zafferano",
  "cannella",
] as const satisfies ReadonlyArray<MemberColorCode>;

// Fails to compile if the enum gets a code that is not in the list above.
type MissingCode = Exclude<
  MemberColorCode,
  (typeof MEMBER_COLOR_CODES)[number]
>;
const allCodesListed: [MissingCode] extends [never] ? true : never = true;
void allCodesListed;

/** Shade shown for each code (`--color-membro-<shade>` in `globals.css`). */
export const MEMBER_COLOR_SHADES: Readonly<Record<MemberColorCode, string>> = {
  pomodoro: "corallo",
  glicine: "glicine",
  salvia: "menta",
  cobalto: "blu",
  zafferano: "ambra",
  lampone: "sabbia",
  ceruleo: "azzurro",
  peonia: "rosa",
  basilico: "ardesia",
  cannella: "cannella",
};

/** Class that sets `--c`, `--c-tinta`, `--c-corsia` and `--c-iniziale`. */
export function memberColorClass(
  code: MemberColorCode | "insieme" | "neutro",
): string {
  return `membro-${code}`;
}

/** Accessible name of a colour, read aloud: `Corallo`. */
export function memberColorLabel(code: MemberColorCode): string {
  return baseMessages[getLocale()].memberColors[code];
}

// The name (`memberColors`) and the gender (`memberColorGenders`) both come
// from the messages; the article is derived from them.
export type ColorGender = "m" | "f";

export function colorGender(code: MemberColorCode): ColorGender {
  return baseMessages[getLocale()].memberColorGenders[code] === "f" ? "f" : "m";
}

/** «il corallo», «la menta», «l'ambra»… */
export function colorWithArticle(code: MemberColorCode): string {
  const name = memberColorLabel(code).toLowerCase();
  if (/^[aeiouàèéìòù]/.test(name)) return `l'${name}`;
  return `${colorGender(code) === "f" ? "la" : "il"} ${name}`;
}
