/*
 * What the synchronisation service needs from a calendar provider (Google,
 * Outlook, iCloud, or the fake provider of the tests). No "use client": server
 * only.
 *
 * Only the fields of #34 §7 exist here. Descriptions, participants, organiser,
 * attachments, video call links, reminders and colours have no place in these
 * types: even when a provider sends them, `toSyncEvent` (sync.ts) drops them.
 */

/** The services linked through their own consent page. */
export type OAuthProviderId = "google" | "outlook";

/** iCloud has no consent page: the mail and an app password (#36). */
export type ProviderId = OAuthProviderId | "icloud";

export const PROVIDER_IDS: readonly ProviderId[] = [
  "google",
  "outlook",
  "icloud",
];

export function isProviderId(value: unknown): value is ProviderId {
  return (PROVIDER_IDS as readonly unknown[]).includes(value);
}

export function isOAuthProviderId(value: unknown): value is OAuthProviderId {
  return value === "google" || value === "outlook";
}

/** The provider refused the credentials (revoked access, changed password). */
export class ProviderAuthError extends Error {
  constructor() {
    super("The provider refused the credentials.");
    this.name = "ProviderAuthError";
  }
}

/** The provider did not answer or asked to slow down: tried again later. */
export class ProviderTemporaryError extends Error {
  constructor() {
    super("The provider is not available now.");
    this.name = "ProviderTemporaryError";
  }
}

/** The provider is not configured on this server (no keys, no fake). */
export class ProviderUnavailableError extends Error {
  constructor() {
    super("The provider is not configured.");
    this.name = "ProviderUnavailableError";
  }
}

export type ProviderAccount = {
  /** Stable id of the account at the provider. */
  id: string;
  email: string;
};

export type ProviderCalendar = {
  id: string;
  name: string;
  isPrimary: boolean;
  isReadOnly: boolean;
};

/** One event, or one occurrence of a repeated event, as FamilyNest reads it. */
export type ProviderEvent = {
  /** Id of the event (of the series, for a repeated one). */
  id: string;
  /** Which occurrence ('' for a single event). */
  occurrenceKey?: string;
  /** etag or change key */
  version?: string;
  title?: string;
  location?: string;
  /** ISO instants, for events with a time */
  startsAt?: string;
  endsAt?: string;
  allDay?: boolean;
  /** Dates (YYYY-MM-DD, end excluded) for events «tutto il giorno» */
  startDate?: string;
  endDate?: string;
  status?: "confirmed" | "tentative" | "cancelled";
  declined?: boolean;
  isPrivate?: boolean;
  isFree?: boolean;
  deleted?: boolean;
};

export type EventsPage = {
  events: ProviderEvent[];
  /** The list is the whole window (what is not in it is deleted here). */
  full: boolean;
  /** Where to start next time (sync token, delta link). */
  cursor: string | null;
};

/**
 * A session with a short-lived access token, kept in memory only. It can only
 * read: nothing is ever created, changed or deleted at the provider (#545).
 */
export interface ProviderSession {
  /**
   * A new refresh token the provider issued while the session was opened or
   * renewed (Outlook sends one at every renewal); null when it did not. The
   * caller saves it encrypted: the old one expires.
   */
  readonly rotatedRefreshToken: string | null;
  listCalendars(): Promise<ProviderCalendar[]>;
  listEvents(
    calendar: { id: string },
    window: { from: Date; to: Date },
    cursor: string | null,
  ): Promise<EventsPage>;
}

interface ProviderBase {
  /** True when the provider has a service that revokes a credential. */
  readonly canRevoke: boolean;
  /**
   * Opens a session with the stored credential (a refresh token, or what
   * `verifyCredentials` gave): the caller does not know what it holds.
   */
  openSession(credential: string): Promise<ProviderSession>;
  revoke(credential: string): Promise<void>;
}

export interface OAuthCalendarProvider extends ProviderBase {
  readonly kind: "oauth";
  readonly id: OAuthProviderId;
  /** The address of the consent page, in the same window. */
  authorizationUrl(params: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
  }): string;
  exchangeCode(params: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<{
    account: ProviderAccount;
    refreshToken: string;
    /** The user left the calendar permission off on the consent page. */
    calendarGranted: boolean;
  }>;
}

export interface PasswordCalendarProvider extends ProviderBase {
  readonly kind: "password";
  readonly id: "icloud";
  /**
   * Checks the mail and the app password (already cleaned, see
   * `app-password.ts`). `userId` is the adult of the verified session, read by
   * the server, never from the request: only the fake provider uses it.
   * `credential` is what the caller encrypts and stores.
   *
   * Throws `ProviderTemporaryError` only when Apple did not answer (network,
   * time out, 5xx, 429: the attempt does not count) and `ProviderAuthError`
   * for a refusal, that is 401, 403 and every other unexpected answer: it
   * counts.
   */
  verifyCredentials(
    email: string,
    appPassword: string,
    context: { userId: string },
  ): Promise<{ account: ProviderAccount; credential: string }>;
}

export type CalendarProvider = OAuthCalendarProvider | PasswordCalendarProvider;
