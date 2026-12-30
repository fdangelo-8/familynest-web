import type { Locator, Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "./animations";
import {
  ICLOUD,
  button,
  expect,
  loginLog,
  openCalendars,
  type FakeCalendar,
  type Linker,
} from "./calendari-collegati";

// Helpers of the page tests of iCloud (#36): the sheet, the route and the
// attempts. The account is always the «iCloud finto standard».

export const ROUTE = "/calendari-collegati/collega/icloud";
export const WRONG_PASSWORD = "zzzz-zzzz-zzzz-zzzz";

export const REFUSED =
  "Apple non ha accettato mail e password. Controlla la mail e crea una nuova password per app: la password del tuo account Apple qui non funziona.";
export const UNAVAILABLE = "iCloud non risponde. Riprova tra qualche minuto.";
export const LINKED_TOAST =
  "iCloud collegato. Scegli quali calendari portare qui.";

/** The right password «in every form» (#36, legend). */
export const SECRETS = [
  ICLOUD.appPassword,
  "abcdefghijklmnop",
  ICLOUD.appPassword.toUpperCase(),
  Buffer.from(`${ICLOUD.email}:${ICLOUD.appPassword}`).toString("base64"),
];

export function expectNoSecret(text: string, where: string) {
  for (const secret of SECRETS) {
    expect(text.includes(secret), `la password è in: ${where}`).toBe(false);
  }
}

export const prepareICloud = (
  who: Linker,
  calendars: FakeCalendar[] = ICLOUD.calendars,
) => who.fake.setup({ userId: who.user.id, ...ICLOUD, calendars });

export const failICloud = (who: Linker, failure: Record<string, unknown>) =>
  who.fake.fail({
    userId: who.user.id,
    provider: "icloud",
    email: ICLOUD.email,
    ...failure,
  });

export const logins = async (who: Linker) =>
  (await loginLog(who.fake, who.user.id)).length;

export const sheetOf = (
  page: Page,
  name: "Collega iCloud" | "Ricollega iCloud" = "Collega iCloud",
) => page.getByRole("dialog", { name, exact: true });

export const mailField = (sheet: Locator) =>
  sheet.getByLabel("Mail del tuo account Apple", { exact: true });

export const passwordField = (sheet: Locator) =>
  sheet.getByLabel("Password per app", { exact: true });

/** Opens the page and the sheet from the row of the empty state. */
export async function openSheet(page: Page) {
  await openCalendars(page);
  await button(page, "Collega iCloud").click();
  const sheet = sheetOf(page);
  await expect(mailField(sheet)).toBeFocused();
  // The focus arrives while the sheet is still sliding in: a forced click,
  // which does not wait for the element to be still, would miss it (#1314).
  await waitForAnimationsToEnd(page);
  return sheet;
}

/** Writes mail and password and touches «Collega iCloud». */
export async function send(
  sheet: Locator,
  password: string,
  email: string = ICLOUD.email,
) {
  await mailField(sheet).fill(email);
  await passwordField(sheet).fill(password);
  await button(sheet, "Collega iCloud").click();
}

/** A POST to the route with the session of the browser of `page`. */
export async function postRoute(
  page: Page,
  who: Linker,
  password: string = ICLOUD.appPassword,
) {
  const response = await page.request.post(ROUTE, {
    headers: { Origin: new URL(who.baseURL).origin },
    data: { email: ICLOUD.email, password },
    maxRedirects: 0,
  });
  expect(response.headers()["cache-control"]).toContain("no-store");
  return {
    status: response.status(),
    body: (await response.json()) as {
      outcome: string;
      accountId?: string;
      retryAt?: string;
    },
  };
}

/**
 * Signs `page` in as `who` and links the fake iCloud through the route. It
 * returns after the first synchronisation, which the route runs after the
 * answer: a failure caused before its end would be overwritten by it.
 */
export async function linkByRoute(
  page: Page,
  who: Linker,
  calendars?: FakeCalendar[],
): Promise<string> {
  await prepareICloud(who, calendars);
  await who.signIn(page);
  const { body } = await postRoute(page, who);
  expect(body.outcome).toBe("linked");
  await expect
    .poll(async () => (await who.accounts())[0]?.last_synced_at ?? null, {
      timeout: 30_000,
      message: "Primo aggiornamento di iCloud",
    })
    .not.toBeNull();
  return body.accountId!;
}

/** The attempts of an adult, oldest first, read with the administrative key. */
export async function attempts(who: Linker, memberId = who.adminMemberId) {
  const { data, error } = await who.user.admin
    .from("calendar_link_attempts")
    .select("id, created_at")
    .eq("member_id", memberId)
    .order("created_at", { ascending: true });
  if (error) throw new Error("Lettura dei tentativi di prova fallita");
  return data as Array<{ id: string; created_at: string }>;
}
