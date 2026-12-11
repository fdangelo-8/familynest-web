import { brandText } from "@/lib/brand";
import { formatAge, formatPastDay, formatValidity } from "@/lib/datetime";
import { plural, t } from "@/lib/i18n";
import { colorWithArticle, type MemberColorCode } from "@/lib/member-colors";
import type { Database } from "@/types/database";
import { it } from "./messages/it";

export type MemberKind = Database["public"]["Enums"]["member_kind"];
export type PetSpecies = Database["public"]["Enums"]["pet_species"];

/** A row of «Persone» or «Animali»: only what the page shows, never a date of birth or an account. */
export type NestMemberRow = {
  id: string;
  kind: MemberKind;
  name: string;
  color: MemberColorCode;
  initials: string;
  isMe: boolean;
  /** Line under the name, already written; `null` for none */
  line: string | null;
  href: string;
};

/** A person in «In attesa». The token is never here. */
export type NestInviteRow = {
  id: string;
  name: string;
  color: MemberColorCode;
  initials: string;
  /** Line under the name, already written */
  line: string;
  /** Only for who organizes: the actions and the sentence */
  actions: {
    /** There is no invitation yet: «Manda l'invito» in place of «Manda di nuovo» */
    first: boolean;
    note: string;
  } | null;
};

export type NestState = "alone" | "couple" | "full";

export type NestData = {
  nestName: string;
  admin: boolean;
  state: NestState;
  people: NestMemberRow[];
  invites: NestInviteRow[];
  pets: NestMemberRow[];
  /** Line of the Nest for the computer bar */
  barLine: string;
  /** The Nest has ten members: the + do not open a form */
  full: boolean;
  /** The page of the proposals exists (`hasAppRoute`) */
  proposals: boolean;
  /** Colours of every member, invited ones included, with the name of who has them */
  taken: Array<{ color: MemberColorCode; by: string }>;
};

const SPECIES_LABEL: Record<PetSpecies, string> = {
  dog: it.petDog,
  cat: it.petCat,
  other: it.petOther,
};

/** «Cane · 4 anni», «Gatto», «Animale». */
export function petLine(species: PetSpecies | null, birthDate: string | null) {
  const label = species ? SPECIES_LABEL[species] : it.petOther;
  if (!birthDate) return label;
  return t(it.petLine, { species: label, age: formatAge(birthDate) });
}

/** «9 anni» for a child; `null` without a date. */
export function childLine(birthDate: string | null): string | null {
  return birthDate ? formatAge(birthDate) : null;
}

/** The line of an invitation, as the person who organizes sees it. */
export function inviteLine(
  invitation: { createdAt: string; expiresAt: string } | null,
  now: Date = new Date(),
): string {
  if (!invitation) return it.inviteNotSent;
  const validity = formatValidity(invitation.expiresAt, now);
  if (!validity) return it.inviteExpired;
  return t(it.inviteSent, {
    day: formatPastDay(invitation.createdAt, now),
    validity,
  });
}

/** The sentence under the actions of an invitation. */
export function inviteNote(name: string, color: MemberColorCode): string {
  return t(it.inviteNote, { name, color: colorWithArticle(color) });
}

export function cancelText(color: MemberColorCode): string {
  return t(it.cancelText, { color: colorWithArticle(color) });
}

/** «Casa Bianchi · 3 persone, 2 animali, 1 invito in attesa»; the parts at zero are left out. */
export function barLine(input: {
  state: NestState;
  nestName: string;
  me: string;
  other: string | null;
  people: number;
  animals: number;
  invites: number;
}): string {
  if (input.state === "alone") {
    return t(it.barAlone, { house: input.nestName });
  }
  if (input.state === "couple" && input.other) {
    return t(it.barCouple, { first: input.me, second: input.other });
  }
  const parts: string[] = [];
  if (input.people > 0) parts.push(plural(it.countPeople, input.people));
  if (input.animals > 0) parts.push(plural(it.countAnimals, input.animals));
  if (input.invites > 0) parts.push(plural(it.countInvites, input.invites));
  return t(it.barCounts, {
    house: input.nestName,
    parts: parts.join(it.countsSeparator),
  });
}

/** Message already written in the sheet «Manda l'invito a <nome>». */
export function defaultMessage(name: string): string {
  return brandText(it.messageDefault, { name });
}

export const MESSAGE_MAX_LENGTH = 280;
