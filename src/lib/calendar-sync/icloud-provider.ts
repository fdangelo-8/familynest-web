import { toDayKey } from "../datetime";
import { compareText } from "../i18n/format";
import { isAppleEmail, normalizeAppPassword } from "./app-password";
import { parseCalendarResource } from "./icloud-ics";
import { childOf, childrenOf, parseXml, type XmlNode } from "./icloud-xml";
import { REQUEST_TIMEOUT_MS, buildCursor, readCursor } from "./http";
import {
  ProviderAuthError,
  ProviderTemporaryError,
  type EventsPage,
  type PasswordCalendarProvider,
  type ProviderCalendar,
  type ProviderEvent,
  type ProviderSession,
} from "./types";

/*
 * iCloud over CalDAV (#36 §4), read only: the only methods are `PROPFIND` and
 * `REPORT`, only over HTTPS and only to the hosts of iCloud (the password
 * never follows a redirect elsewhere). Everything comes from outside, no
 * `server-only`, no environment, so the tests load it in Node with simulated
 * answers.
 *
 * Nothing here logs, and no error carries an address, a mail, a password, a
 * header or a body: only the two fixed classes of `types.ts` leave.
 */

const ROOT = "https://caldav.icloud.com/";
const HOSTS = /^(?:caldav|p\d{1,3}-caldav)\.icloud\.com$/;
const MAX_REDIRECTS = 3;
const MAX_ANSWER_BYTES = 10 * 1024 * 1024;
const CURSOR_PREFIX = "c1";

export type ICloudOptions = {
  fetch: typeof fetch;
  now: () => Date;
  /** Time limit of a request (10 s unless a test says otherwise). */
  timeoutMs?: number;
};

type Method = "PROPFIND" | "REPORT";

type Request = {
  method: Method;
  url: string;
  depth: "0" | "1";
  body: string;
  /**
   * The answer to a sync token Apple no longer accepts: given back as
   * `expired` instead of being read as a refusal of the password.
   */
  syncToken?: boolean;
  /**
   * While linking: any unexpected answer other than network, time out, 5xx and
   * 429 is a refusal, so that it counts for the limit of the attempts (#1228).
   * While synchronising the same answers are temporary.
   */
  linking?: boolean;
};

type Answer = { url: string; expired: boolean; responses: XmlNode[] };

function allowedUrl(value: string, base: string): string | null {
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !HOSTS.test(url.hostname)) return null;
  if (url.port || url.username || url.password) return null;
  return url.toString();
}

/** An answer that was not expected: what it means depends on the caller. */
function unexpected(linking: boolean | undefined): Error {
  return linking ? new ProviderAuthError() : new ProviderTemporaryError();
}

/** The body of the answer, or null when it is too big. */
async function readLimited(response: Response): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_ANSWER_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(decoder.decode(value, { stream: true }));
  }
  parts.push(decoder.decode());
  return parts.join("");
}

async function send(
  options: ICloudOptions,
  authorization: string,
  request: Request,
): Promise<Answer> {
  const signal = AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const refused = () => unexpected(request.linking);
  let url = request.url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let status: number;
    let location: string | null;
    let text: string | null;
    try {
      const response = await options.fetch(url, {
        method: request.method,
        headers: {
          Authorization: authorization,
          "Content-Type": "application/xml; charset=utf-8",
          Depth: request.depth,
        },
        body: request.body,
        redirect: "manual",
        cache: "no-store",
        signal,
      });
      status = response.status;
      location = response.headers.get("location");
      text = await readLimited(response);
    } catch {
      // Network or time out. The cause is dropped on purpose: it could carry
      // the address or a header.
      throw new ProviderTemporaryError();
    }

    if (text === null) {
      throw status === 429 || status >= 500
        ? new ProviderTemporaryError()
        : refused();
    }
    if ([301, 302, 307, 308].includes(status)) {
      const next = location ? allowedUrl(location, url) : null;
      if (!next) throw refused();
      url = next;
      continue;
    }
    if (
      request.syncToken &&
      [403, 409, 410, 412].includes(status) &&
      text.includes("valid-sync-token")
    ) {
      return { url, expired: true, responses: [] };
    }
    if (status === 401 || status === 403) throw new ProviderAuthError();
    if (status === 429 || status >= 500) throw new ProviderTemporaryError();
    if (status !== 207) throw refused();
    const root = parseXml(text);
    if (root?.name !== "multistatus") throw refused();
    return { url, expired: false, responses: root.children };
  }
  throw refused();
}

// ---------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

const NAMESPACES =
  'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:cs="http://calendarserver.org/ns/"';

function propfind(props: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><d:propfind ${NAMESPACES}><d:prop>${props}</d:prop></d:propfind>`;
}

function hrefOf(node: XmlNode | undefined): string | null {
  return childOf(node, "href")?.text.trim() || null;
}

/** The properties Apple answered with «200» for one item. */
function propsOf(response: XmlNode): Map<string, XmlNode> {
  const props = new Map<string, XmlNode>();
  for (const propstat of childrenOf(response, "propstat")) {
    const status = childOf(propstat, "status")?.text ?? "";
    if (!status.includes(" 200 ")) continue;
    for (const prop of childOf(propstat, "prop")?.children ?? []) {
      props.set(prop.name, prop);
    }
  }
  return props;
}

function pathOf(url: string): string {
  return new URL(url).pathname;
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

async function findPrincipal(
  options: ICloudOptions,
  authorization: string,
  linking: boolean,
): Promise<string> {
  const answer = await send(options, authorization, {
    method: "PROPFIND",
    url: ROOT,
    depth: "0",
    body: propfind("<d:current-user-principal/>"),
    linking,
  });
  for (const response of itemsOf(answer)) {
    const href = hrefOf(propsOf(response).get("current-user-principal"));
    const url = href ? allowedUrl(href, answer.url) : null;
    if (url) return url;
  }
  throw unexpected(linking);
}

/** The `response` elements of a `multistatus`. */
function itemsOf(answer: Answer): XmlNode[] {
  return answer.responses.filter((node) => node.name === "response");
}

type Home = { url: string; defaultPath: string | null };

async function findHome(
  options: ICloudOptions,
  authorization: string,
  principal: string,
): Promise<Home> {
  const answer = await send(options, authorization, {
    method: "PROPFIND",
    url: principal,
    depth: "0",
    body: propfind("<c:calendar-home-set/><c:schedule-default-calendar-URL/>"),
  });
  for (const response of itemsOf(answer)) {
    const props = propsOf(response);
    const href = hrefOf(props.get("calendar-home-set"));
    const url = href ? allowedUrl(href, answer.url) : null;
    if (!url) continue;
    const preferred = hrefOf(props.get("schedule-default-calendar-url"));
    const preferredUrl = preferred ? allowedUrl(preferred, url) : null;
    return { url, defaultPath: preferredUrl ? pathOf(preferredUrl) : null };
  }
  throw new ProviderTemporaryError();
}

async function listCalendars(
  options: ICloudOptions,
  authorization: string,
  home: Home,
): Promise<ProviderCalendar[]> {
  const answer = await send(options, authorization, {
    method: "PROPFIND",
    url: home.url,
    depth: "1",
    body: propfind(
      "<d:displayname/><d:resourcetype/><d:current-user-privilege-set/>" +
        "<c:supported-calendar-component-set/><c:schedule-default-calendar-URL/>",
    ),
  });
  let defaultPath = home.defaultPath;
  const found: ProviderCalendar[] = [];
  for (const response of itemsOf(answer)) {
    const props = propsOf(response);
    // Apple writes the default calendar on the scheduling inbox.
    const preferred = hrefOf(props.get("schedule-default-calendar-url"));
    const preferredUrl = preferred ? allowedUrl(preferred, answer.url) : null;
    if (preferredUrl) defaultPath ??= pathOf(preferredUrl);

    const types = props.get("resourcetype");
    if (!childOf(types, "calendar")) continue;
    if (childOf(types, "schedule-inbox") || childOf(types, "schedule-outbox")) {
      continue;
    }
    // Lists of Reminders hold only `VTODO`.
    const components = childrenOf(
      props.get("supported-calendar-component-set"),
      "comp",
    );
    if (!components.some((c) => c.nameAttribute === "VEVENT")) continue;
    const href = hrefOf(response);
    const url = href ? allowedUrl(href, answer.url) : null;
    if (!url) continue;
    const id = pathOf(url);
    if (id.length > 1_024) continue;
    const privileges = childrenOf(
      props.get("current-user-privilege-set"),
      "privilege",
    );
    const canWrite = privileges.some((p) =>
      p.children.some((c) =>
        ["write", "write-content", "all"].includes(c.name),
      ),
    );
    found.push({
      id,
      name: props.get("displayname")?.text.trim() || id,
      isPrimary: false,
      isReadOnly: !canWrite,
    });
  }
  const primary =
    found.find((c) => c.id === defaultPath) ??
    [...found].sort((a, b) => compareText(a.name, b.name))[0];
  if (primary) primary.isPrimary = true;
  return found;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

function stamp(date: Date): string {
  return date
    .toISOString()
    .replace(/\.\d{3}/, "")
    .replaceAll(/[-:]/g, "");
}

async function readSyncToken(
  options: ICloudOptions,
  authorization: string,
  url: string,
): Promise<string | null> {
  const answer = await send(options, authorization, {
    method: "PROPFIND",
    url,
    depth: "0",
    body: propfind("<d:sync-token/>"),
  });
  for (const response of itemsOf(answer)) {
    const token = propsOf(response).get("sync-token")?.text.trim();
    if (token) return token;
  }
  return null;
}

async function readWindow(
  options: ICloudOptions,
  authorization: string,
  url: string,
  accountEmail: string,
  window: { from: Date; to: Date },
): Promise<ProviderEvent[]> {
  const range = `start="${stamp(window.from)}" end="${stamp(window.to)}"`;
  const answer = await send(options, authorization, {
    method: "REPORT",
    url,
    depth: "1",
    body:
      `<?xml version="1.0" encoding="utf-8"?><c:calendar-query ${NAMESPACES}>` +
      `<d:prop><d:getetag/><c:calendar-data><c:expand ${range}/></c:calendar-data></d:prop>` +
      `<c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT">` +
      `<c:time-range ${range}/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`,
  });
  const events: ProviderEvent[] = [];
  for (const response of itemsOf(answer)) {
    const props = propsOf(response);
    const data = props.get("calendar-data")?.text;
    if (!data) continue;
    events.push(
      ...parseCalendarResource(data, {
        accountEmail,
        window,
        version: props.get("getetag")?.text.trim(),
      }),
    );
  }
  return events;
}

/**
 * Whether something changed since the token. A deletion gives only an address,
 * not the event, so any change means: read the whole window again.
 */
async function changesSince(
  options: ICloudOptions,
  authorization: string,
  url: string,
  token: string,
): Promise<{ changed: boolean; token: string }> {
  const answer = await send(options, authorization, {
    method: "REPORT",
    url,
    depth: "0",
    body:
      `<?xml version="1.0" encoding="utf-8"?><d:sync-collection ${NAMESPACES}>` +
      `<d:sync-token>${escapeXml(token)}</d:sync-token><d:sync-level>1</d:sync-level>` +
      `<d:prop><d:getetag/></d:prop></d:sync-collection>`,
    syncToken: true,
  });
  if (answer.expired || itemsOf(answer).length > 0) {
    return { changed: true, token };
  }
  // The new token of the answer is a child of `multistatus` itself.
  const next = answer.responses.find((n) => n.name === "sync-token");
  return { changed: false, token: next?.text.trim() || token };
}

// ---------------------------------------------------------------------------
// The provider
// ---------------------------------------------------------------------------

function basic(email: string, appPassword: string): string {
  return `Basic ${Buffer.from(`${email}:${appPassword}`, "utf8").toString("base64")}`;
}

/** What is encrypted for an iCloud account: the mail, then the app password. */
function joinCredential(email: string, appPassword: string): string {
  return `${email}\n${appPassword}`;
}

function splitCredential(credential: string) {
  const [email, appPassword, extra] = credential.split("\n");
  if (!email || !appPassword || extra !== undefined) {
    throw new ProviderAuthError();
  }
  return { email, appPassword };
}

export function createICloudProvider(
  options: ICloudOptions,
): PasswordCalendarProvider {
  return {
    kind: "password",
    id: "icloud",
    // Apple has no service that revokes an app password: only our encrypted
    // copy is deleted.
    canRevoke: false,

    async verifyCredentials(rawEmail, rawPassword) {
      // Cleaned again here: the credential is two lines, whoever calls.
      const email = isAppleEmail(rawEmail);
      const appPassword = normalizeAppPassword(rawPassword);
      if (!email || !appPassword) throw new ProviderAuthError();
      const principal = await findPrincipal(
        options,
        basic(email, appPassword),
        true,
      );
      // The path of the principal does not change when the mail does.
      const id = pathOf(principal);
      if (id.length > 255) throw new ProviderAuthError();
      return {
        account: { id, email },
        credential: joinCredential(email, appPassword),
      };
    },

    async openSession(credential) {
      const { email, appPassword } = splitCredential(credential);
      const authorization = basic(email, appPassword);
      const principal = await findPrincipal(options, authorization, false);
      const home = await findHome(options, authorization, principal);
      return createSession(options, authorization, email, home);
    },

    async revoke() {},
  };
}

function createSession(
  options: ICloudOptions,
  authorization: string,
  email: string,
  home: Home,
): ProviderSession {
  return {
    rotatedRefreshToken: null,

    listCalendars: () => listCalendars(options, authorization, home),

    async listEvents(calendar, window, cursor): Promise<EventsPage> {
      const url = allowedUrl(calendar.id, home.url);
      if (!url) throw new ProviderTemporaryError();
      const today = toDayKey(options.now());
      const known = readCursor(CURSOR_PREFIX, cursor, today);
      if (known) {
        const since = await changesSince(options, authorization, url, known);
        if (!since.changed) {
          return {
            events: [],
            full: false,
            cursor: buildCursor(CURSOR_PREFIX, today, since.token),
          };
        }
      }
      // The token is read first: what changes meanwhile is seen next time.
      const token = await readSyncToken(options, authorization, url);
      const events = await readWindow(
        options,
        authorization,
        url,
        email,
        window,
      );
      return {
        events,
        full: true,
        cursor: buildCursor(CURSOR_PREFIX, today, token),
      };
    },
  };
}
