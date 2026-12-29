import { expect, type Page } from "@playwright/test";
import { romeInstant, type CasaNest, type Day } from "../fixtures/casa";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { installApp, queuedEvent, seedDeposit } from "../fixtures/device-data";
import { fit, withNest, type EventSpec } from "./calendario-settimana-helpers";

// Visual and accessibility tests of the rows «In attesa di connessione» and of
// the notice «Senza rete» of the calendar (#1199, `ap1-43`, 691 grafica §3.2,
// §3.3). Throwaway Nest; clock of Tuesday 1 December 2026, the day of the
// drawing, at 7:30: «Scuola» read from the server and «Minibasket Tommaso» still
// on the phone.

export const DAY: Day = "2026-12-01";
export const NOW = romeInstant(DAY, 7, 30);
export const WEEK_PATH = "/calendario?settimana=2026-11-30";
export const DAY_PATH = `/calendario/giorno?giorno=${DAY}`;
export const MONTH_PATH = "/calendario/mese?mese=2026-12";

export const PENDING = "In attesa di connessione";
export const NOTICE =
  "Senza rete. Quello che aggiungi resta sul telefono e parte appena torna.";
export const NOTICE_NO_QUEUE = "Senza rete. Per aggiungere aspetta che torni.";
export const QUEUED_TITLE = "Minibasket Tommaso";
export const LONG_TITLE =
  "Visita di controllo dal dentista per Tommaso e poi merenda dai nonni";

const SCHOOL: EventSpec = {
  who: "Marco",
  title: "Scuola",
  day: DAY,
  from: "8:10",
  to: "9:00",
  participants: ["Sofia", "Tommaso", "Marco"],
  escort: "Marco",
};

export type Queued = {
  title?: string;
  /** "H:MM" in Europe/Rome, on the day of the drawing */
  from?: string;
  to?: string;
  people?: string[];
  /** Who takes them: after the sending the second line is «La porta …» */
  escort?: string;
};

export const MINIBASKET: Queued = {
  title: QUEUED_TITLE,
  from: "17:00",
  to: "18:00",
  people: ["Tommaso", "Marco", "Laura"],
};

export const withSchool = (body: (nest: CasaNest) => Promise<void>) =>
  withNest([SCHOOL], body);

export async function pageIsRead(page: Page) {
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
    timeout: 30_000,
  });
}

/** Marco opens `path` with the network; `installed` is the app on the phone. */
export async function openCalendar(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  path: string,
  installed = true,
) {
  await page.clock.setFixedTime(NOW);
  if (installed) await installApp(page);
  await nest.signIn(page, baseURL, "Marco");
  await page.goto(path);
  await expect(page.locator("main").first()).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByText("Scuola").filter({ visible: true }).first(),
  ).toBeAttached({ timeout: 30_000 });
  await pageIsRead(page);
  // The installed app opens with the splash: it must be gone.
  await expect(page.locator(".splash").filter({ visible: true })).toHaveCount(
    0,
    { timeout: 30_000 },
  );
}

/**
 * From 900 px the notice of 671 §9 comes with the next reading that fails: the
 * reading is asked here, so that every screenshot has it.
 */
export async function failedReadingShown(page: Page) {
  await expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(new Event("familynest:events-changed")),
    );
    await expect(
      page
        .getByText(/Non riusciamo ad aggiornare il calendario|non si aggiorna/)
        .filter({ visible: true }),
    ).toBeVisible({ timeout: 2_000 });
  }).toPass();
}

/** The network goes, then the entries are on the phone as the app leaves them. */
export async function goOfflineWith(
  page: Page,
  nest: CasaNest,
  entries: Queued[],
) {
  await page.context().setOffline(true);
  if (entries.length === 0) return;
  await seedDeposit(page, {
    queue: entries.map((entry) => {
      const base = queuedEvent({
        householdId: nest.householdId,
        meId: nest.members.Marco!,
        createdAt: NOW,
        title: entry.title ?? QUEUED_TITLE,
      });
      const at = (time: string) => {
        const [hour, minute] = time.split(":").map(Number);
        return romeInstant(DAY, hour!, minute!).toISOString();
      };
      return {
        ...base,
        params: {
          ...base.params,
          p_starts_at: at(entry.from ?? "17:00"),
          p_ends_at: at(entry.to ?? "18:00"),
          p_member_ids: (entry.people ?? ["Marco"]).map(
            (name) => nest.members[name]!,
          ),
          ...(entry.escort
            ? { p_escort_member_id: nest.members[entry.escort]! }
            : {}),
        },
      };
    }),
  });
  await expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(new Event("offline-queue-changed")),
    );
    await expect(page.locator("main [data-in-attesa]").first()).toBeAttached({
      timeout: 2_000,
    });
  }).toPass();
}

/** At rest: fonts, dissolves over, pointer away, window as tall as the page. */
export async function shoot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
  await page.mouse.move(0, 0);
  await fit(page);
  await expect(page).toHaveScreenshot(name);
}
