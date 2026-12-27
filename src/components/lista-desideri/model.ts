import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import type { IconName } from "@/components/ui/Icon/Icon";
import { DEFAULT_LOCALE, LOCALE_TAGS, plural, t } from "@/lib/i18n";
import { nextBirthday, nextChristmas } from "@/components/liste-desideri/model";
import {
  dayAndMonth,
  formatMonthName,
  formatWeekdayLower,
  toDayKey,
} from "@/lib/datetime";
import { it } from "./messages/it";

const TAG = LOCALE_TAGS[DEFAULT_LOCALE];

/*
 * What the wish list of a child reads and how it turns into text (#32, A15
 * #548). Pure functions: «now» is always an argument (the page takes it in the
 * browser).
 */

export const IDEA_MAX = 80;
export const NOTE_MAX = 80;
export const LINK_MAX = 2000;
export const SHOP_MAX = 40;
/** Most ideas in a list, as in the database */
export const MAX_IDEAS = 50;
/** Highest price the database takes, in euro cents */
export const PRICE_MAX_CENTS = 9_999_999;

export type Occasion = "christmas" | "birthday" | "none";

export type WishItem = {
  id: string;
  title: string;
  note: string | null;
  /** «Solo per noi»: sizes and shoe numbers, never shown from the link */
  privateNote: string | null;
  /** Euro cents, or null */
  priceCents: number | null;
  occasion: Occasion;
  /** Who added it: id of an adult of the Nest, or null if no longer there */
  addedById: string | null;
  createdAt: string;
  /** Somebody took it. The name of who gives is never read here. */
  reserved: boolean;
};

export type WishlistData = {
  child: {
    id: string;
    name: string;
    color: MemberColor;
    /** `YYYY-MM-DD` */
    birthDate: string | null;
  };
  items: WishItem[];
  /** Names of the adults who added the ideas, by id of the member */
  authors: Record<string, string>;
  /** The member of who is looking, or null */
  meId: string | null;
  /** `expires_at` of the active link (not disabled, not expired), or null */
  activeLinkExpiresAt: string | null;
  /**
   * The latest link when none is active: it ran out (`expired`) or was turned
   * off (`disabled`). `null` when there was never a link or one is active.
   */
  endedLink: { kind: "expired" | "disabled"; expiresAt: string } | null;
  readAt: Date;
};

/** `14 dicembre`: day and month, never the year. */
export function dayAndMonthName(day: number, month: number): string {
  return new Date(Date.UTC(2000, month - 1, day)).toLocaleDateString(TAG, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** «14 maggio» of a `YYYY-MM-DD` key. */
function dayMonthOf(dayKey: string): string {
  return `${Number(dayKey.slice(8, 10))} ${formatMonthName(dayKey).toLowerCase()}`;
}

export type Pill = {
  occasion: Occasion;
  label: string;
  /** The day of the occasion; null for «Senza occasione» */
  dayKey: string | null;
};

/**
 * The pills of a list with ideas: Christmas and the birthday (only with a
 * birth date) by date, on the same day the birthday first; «Senza occasione»
 * last.
 */
export function buildPills(birthDate: string | null, today: string): Pill[] {
  const dated: Pill[] = [
    {
      occasion: "christmas",
      label: it.pillChristmas,
      dayKey: nextChristmas(today),
    },
  ];
  if (birthDate) {
    const next = nextBirthday(birthDate, today);
    dated.push({
      occasion: "birthday",
      label: it.pillBirthday.replace("{date}", dayMonthOf(next.dayKey)),
      dayKey: next.dayKey,
    });
  }
  dated.sort((a, b) => {
    const left = a.dayKey ?? "";
    const right = b.dayKey ?? "";
    if (left !== right) return left < right ? -1 : 1;
    return a.occasion === "birthday" ? -1 : 1;
  });
  return [...dated, { occasion: "none", label: it.pillNone, dayKey: null }];
}

/** The pill chosen when the page opens: the one with the nearest date. */
export function defaultOccasion(pills: readonly Pill[]): Occasion {
  return pills[0]?.occasion ?? "none";
}

/** Under the name: «Natale · venerdì 25 dicembre». */
export function subtitleOf(
  occasion: Occasion,
  birthDate: string | null,
  today: string,
): string {
  if (occasion === "none") return it.pillNone;
  const dayKey =
    occasion === "christmas"
      ? nextChristmas(today)
      : birthDate
        ? nextBirthday(birthDate, today).dayKey
        : nextChristmas(today);
  const name = occasion === "christmas" ? it.pillChristmas : it.subBirthday;
  return `${name} · ${formatWeekdayLower(dayKey)} ${dayMonthOf(dayKey)}`;
}

/** Under the name of an empty list: the next birthday, else Christmas. */
export function emptySubtitle(birthDate: string | null, today: string): string {
  return subtitleOf(birthDate ? "birthday" : "christmas", birthDate, today);
}

/** The ideas of a pill, the latest added first. */
export function itemsOf(
  items: ReadonlyArray<WishItem>,
  occasion: Occasion,
): WishItem[] {
  return items
    .filter((item) => item.occasion === occasion)
    .sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
    );
}

const priceFormat = new Intl.NumberFormat(TAG, {
  useGrouping: "always",
});
const priceFormatCents = new Intl.NumberFormat(TAG, {
  useGrouping: "always",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** «circa 45 €», «circa 45,50 €», «circa 1.200 €»; spaces that do not break. */
export function priceText(cents: number | null): string {
  if (cents == null || !Number.isInteger(cents) || cents <= 0) return "";
  const number =
    cents % 100 === 0
      ? priceFormat.format(cents / 100)
      : priceFormatCents.format(cents / 100);
  return t(it.price, { amount: number });
}

/**
 * Euro cents of what was typed («45», «24,90», «1.200»), or null when it is
 * not a price between 0,01 and 99.999,99 euros.
 */
export function parsePrice(text: string): number | null {
  const clean = text.trim().replace(/\s+/g, "");
  const match = /^(\d{1,3}(?:\.\d{3})+|\d{1,5})(?:,(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const euros = Number((match[1] ?? "").replace(/\./g, ""));
  const cents = Number((match[2] ?? "").padEnd(2, "0"));
  const total = euros * 100 + cents;
  return total >= 1 && total <= PRICE_MAX_CENTS ? total : null;
}

/** The parts of the line under an idea, joined with «·» (spec §3). */
export function ideaLine(item: WishItem, data: WishlistData): string {
  const own = [item.privateNote, item.note]
    .filter((part): part is string => Boolean(part))
    .join(", ");
  const author =
    item.addedById === null
      ? null
      : item.addedById === data.meId
        ? it.ideaMine
        : data.authors[item.addedById]
          ? it.ideaOf.replace("{name}", data.authors[item.addedById] ?? "")
          : null;
  return [own || null, priceText(item.priceCents) || null, author]
    .filter((part): part is string => part !== null)
    .join(it.separator);
}

const WORDS: ReadonlyArray<readonly [IconName, readonly string[]]> = [
  ["book", ["libro", "libri", "fumetto", "fumetti", "albo"]],
  [
    "shirt",
    [
      "body",
      "maglia",
      "maglietta",
      "felpa",
      "vestito",
      "gonna",
      "pantaloni",
      "pigiama",
      "giacca",
      "cappotto",
      "tuta",
      "scarpe",
      "calze",
    ],
  ],
  [
    "volleyball",
    [
      "pattini",
      "pallone",
      "palla",
      "bici",
      "bicicletta",
      "monopattino",
      "racchetta",
      "skateboard",
      "sci",
    ],
  ],
  [
    "backpack",
    [
      "astuccio",
      "zaino",
      "quaderno",
      "quaderni",
      "diario",
      "pennarelli",
      "colori",
      "matite",
    ],
  ],
];

/** The icon of an idea from the words of its title (spec §5), a star for the rest. */
export function ideaIcon(title: string): IconName {
  const clean = title.trim();
  if (/^«.*»$/.test(clean)) return "book";
  const words = new Set(
    clean
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  for (const [icon, list] of WORDS) {
    if (list.some((word) => words.has(word))) return icon;
  }
  return "star";
}

export type ShareView =
  | { kind: "none" }
  | {
      kind: "expired";
      /** «Era attivo fino al 15 dicembre» */
      until: string;
    }
  | { kind: "disabled" }
  | { kind: "no-birth" }
  | {
      kind: "active";
      /** «Attivo fino al 15 dicembre» */
      until: string;
      /** «2 regali già presi» */
      taken: string;
    };

/** Plural of «regalo già preso» for the block of the link. */
function takenText(count: number): string {
  return plural(it.taken, count);
}

/** What the block of the link says (#32 §3.3, kept until A15 part 4). */
export function shareView(data: WishlistData): ShareView {
  if (data.activeLinkExpiresAt) {
    const expires = new Date(data.activeLinkExpiresAt);
    // The link works until the day before the expiry (midnight of Rome).
    const lastDay = new Date(expires.getTime() - 1);
    const taken = data.items.filter((item) => item.reserved).length;
    return {
      kind: "active",
      until: t(it.activeUntil, { date: dayAndMonth(lastDay, data.readAt) }),
      taken: takenText(taken),
    };
  }
  if (
    !data.child.birthDate ||
    !nextBirthday(data.child.birthDate, toDayKey(data.readAt))
  ) {
    return { kind: "no-birth" };
  }
  if (data.endedLink?.kind === "disabled") return { kind: "disabled" };
  if (data.endedLink?.kind === "expired") {
    const lastDay = new Date(new Date(data.endedLink.expiresAt).getTime() - 1);
    return {
      kind: "expired",
      until: t(it.endedUntil, { date: dayAndMonth(lastDay, data.readAt) }),
    };
  }
  return { kind: "none" };
}

/** Spaces at the ends removed and runs of spaces made one, as in the database. */
export function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** True for an address that starts with `http://` or `https://` and has a host. */
export function isShopAddress(text: string): boolean {
  try {
    const url = new URL(text);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname !== ""
    );
  } catch {
    return false;
  }
}

// ------------------------------------------------------------ one idea (part 3)

const SLUGS: Record<string, Occasion> = {
  natale: "christmas",
  compleanno: "birthday",
  senza: "none",
};

/** `?occasione=` of the address for an occasion. */
export function occasionSlug(occasion: Occasion): string {
  return (
    Object.entries(SLUGS).find(([, value]) => value === occasion)?.[0] ??
    "senza"
  );
}

/** The occasion of `?occasione=`, or null for an unknown or missing value. */
export function occasionOfSlug(slug: string | null): Occasion | null {
  return slug !== null && Object.hasOwn(SLUGS, slug)
    ? (SLUGS[slug] ?? null)
    : null;
}

/** What the page of an idea reads (the name of who gives is only read here). */
export type IdeaDetail = {
  id: string;
  title: string;
  note: string | null;
  privateNote: string | null;
  priceCents: number | null;
  occasion: Occasion;
  url: string | null;
  shopName: string | null;
  addedById: string | null;
  createdAt: string;
  reservation: { giverName: string; createdAt: string } | null;
  /** Names of the other adults with an account (only read when it is taken) */
  otherAdults: string[];
};

/** The line under the title: «Per Sofia · Natale», «Per Sofia» without occasion. */
export function ideaForLine(name: string, occasion: Occasion): string {
  if (occasion === "none") return t(it.ideaFor, { name });
  return t(it.ideaForOccasion, {
    name,
    occasion: occasion === "christmas" ? it.pillChristmas : it.subBirthday,
  });
}

/** «Lo vedi solo tu», «Lo vedete solo tu, Laura e Paolo». */
export function whoSees(names: readonly string[]): string {
  if (names.length === 0) return it.whoOne;
  const joined =
    names.length === 1
      ? (names[0] ?? "")
      : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1] ?? ""}`;
  return t(it.whoMany, { names: joined });
}

/** The shop of an idea: its name, else the domain of the link without `www.`. */
export function shopOf(idea: IdeaDetail): string | null {
  if (idea.shopName) return idea.shopName;
  if (!idea.url) return null;
  try {
    return new URL(idea.url).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

/** «da Laura, il 4 novembre», «da te, il 4 novembre», «il 4 novembre». */
export function addedLine(
  idea: IdeaDetail,
  data: WishlistData,
  now: Date,
): string {
  const date = dayAndMonth(new Date(idea.createdAt), now);
  if (idea.addedById !== null && idea.addedById === data.meId) {
    return t(it.addedByMe, { date });
  }
  const author = idea.addedById ? data.authors[idea.addedById] : undefined;
  return author
    ? t(it.addedBy, { name: author, date })
    : t(it.addedOn, { date });
}

/** The text of the box «Prenotato da …» of a taken idea. */
export function reservedText(idea: IdeaDetail, now: Date): string {
  if (!idea.reservation) return "";
  return t(it.reservedBox, {
    giver: idea.reservation.giverName,
    date: dayAndMonth(new Date(idea.reservation.createdAt), now),
    who: whoSees(idea.otherAdults),
  });
}
