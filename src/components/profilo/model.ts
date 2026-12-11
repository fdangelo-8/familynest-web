import { t } from "@/lib/i18n";
import { joinNames } from "@/lib/spaces";
import { narrowVisibility, type StoredVisibility } from "@/lib/visibility";
import { it } from "./messages/it";

/*
 * Plain module (no "use client"): shared by the page, the two routes and the
 * client components of «Il tuo profilo» (#38, #550).
 */

export type Failure = "network" | "server";

/** How the notifications arrive (`notification_delivery_mode`). */
export type DeliveryMode = keyof typeof it.delivery;

/** The line under «Notifiche»: the way of receiving them. */
export function deliveryLabel(mode: DeliveryMode): string {
  return it.delivery[mode];
}

/** Longest name of the account (`profiles_display_name_length`). */
export const NAME_MAX_LENGTH = 100;

/**
 * The page of A19 (#552) with «Mail e password». The mail and password links
 * show only when `hasAppRoute` knows this address (stated by A19 when it adds
 * its row to `app-routes.ts`).
 */
export const ACCOUNT_PAGE = "/profilo/account";

export type SignIn = {
  /** The account has a password: the row shows the date, the action is allowed */
  withMail: boolean;
  /** «Accedi con Google» when there is no mail sign-in, else `null` */
  text: string | null;
};

/**
 * How the person signs in, from the providers of the identities. Apple and
 * Google are named in that order; an account with none of the two (or with
 * the mail) has a password. Only the service names are used, never ids.
 */
export function signInOf(providers: ReadonlyArray<string>): SignIn {
  const withMail =
    providers.includes("email") ||
    !(providers.includes("apple") || providers.includes("google"));
  if (withMail) return { withMail: true, text: null };
  const names: string[] = [];
  if (providers.includes("apple")) names.push("Apple");
  if (providers.includes("google")) names.push("Google");
  return {
    withMail: false,
    text: t(it.signInWith, { services: joinNames(names) }),
  };
}

/*
 * Labels of the values saved in the profile that the page no longer shows
 * (the starting lens, the default visibility, the morning summary). The file
 * «I tuoi dati» still writes them, so they stay here.
 */
export type StartLens = "io" | "nest";
export type DefaultVisibility = "private" | "busy" | "household";

export { digestTimeLabel, toDigestTime } from "@/lib/digest";

const LENS_LABELS: Record<StartLens, string> = { io: "Io", nest: "Nest" };

const VISIBILITY_LABELS: Record<DefaultVisibility, string> = {
  private: "Solo io",
  busy: "Occupato",
  household: "Tutto il Nest",
};

export function lensLabel(value: StartLens): string {
  return LENS_LABELS[value] ?? "Io";
}

export function visibilityLabel(value: StoredVisibility): string {
  return VISIBILITY_LABELS[narrowVisibility(value)] ?? "Occupato";
}

/**
 * «Con Google», «Con la mail», «Con Google e la mail»: the identities of the
 * account in the order Apple, Google, mail. Unknown ones are not named; an
 * account with none of them reads as «Con la mail».
 */
export function accessText(providers: ReadonlyArray<string>): string {
  const names: string[] = [];
  if (providers.includes("apple")) names.push("Apple");
  if (providers.includes("google")) names.push("Google");
  if (providers.includes("email")) names.push("la mail");
  return `Con ${joinNames(names.length > 0 ? names : ["la mail"])}`;
}

/** What deleting the account does to the Nest, as the dialog needs it. */
export type DeletionOutlook = {
  /** No other adult has an account: the Nest goes away with the account */
  isLastAdultWithAccount: boolean;
  /** Who stays (adults and children, no pets), in order of insertion */
  remainingNames: string[];
  /** The one who becomes administrator, when the person is the only one */
  newAdministratorName: string | null;
};
