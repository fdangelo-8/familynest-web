import { expect, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";
import { romeInstant, type CasaNest, type Day } from "../fixtures/casa";
import { queuedEvent, seedDeposit } from "../fixtures/device-data";
import { installApp, splash } from "../fixtures/splash";
import { withNest, type EventSpec } from "./calendario-settimana-helpers";

// Visual and accessibility tests of Oggi with what waits on the phone (#1204,
// #1199, `ap1-43`, `rt1-23`). Throwaway Nest with its starter list already
// closed; clock of Tuesday 1 December 2026, 15:52 in Rome. «Scuola» (today and
// tomorrow) is read from the server, the other events are still on the phone:
// one already past and one to come today, one tomorrow and one on Friday (only
// «I prossimi giorni» of the computer shows it).

export const TODAY: Day = "2026-12-01";
export const TOMORROW: Day = "2026-12-02";
export const FRIDAY: Day = "2026-12-04";
export const NOW = romeInstant(TODAY, 15, 52);

const school = (day: Day): EventSpec => ({
  who: "Marco",
  title: "Scuola",
  day,
  from: "8:10",
  to: "9:00",
  participants: ["Sofia", "Tommaso", "Marco"],
  escort: "Marco",
});

type Queued = {
  title: string;
  day: Day;
  from: string;
  to: string;
  people: string[];
};

export const PAST = "Palestra";
export const NEXT = "Minibasket Tommaso";
export const TOMORROW_TITLE = "Dentista Tommaso";
export const LATER_TITLE = "Cena dai nonni";

export const QUEUED: Queued[] = [
  { title: PAST, day: TODAY, from: "7:00", to: "8:00", people: ["Marco"] },
  {
    title: NEXT,
    day: TODAY,
    from: "17:00",
    to: "18:00",
    people: ["Tommaso", "Marco", "Laura"],
  },
  {
    title: TOMORROW_TITLE,
    day: TOMORROW,
    from: "16:00",
    to: "17:00",
    people: ["Tommaso"],
  },
  {
    title: LATER_TITLE,
    day: FRIDAY,
    from: "19:30",
    to: "21:30",
    people: ["Marco", "Laura"],
  },
];

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

export const withOggi = (body: (nest: CasaNest) => Promise<void>) =>
  withNest([school(TODAY), school(TOMORROW)], async (nest) => {
    const { error } = await nest.users
      .Marco!.admin.from("households")
      .update({ starter_list_completed_at: "2026-10-01T10:00:00Z" })
      .eq("id", nest.householdId);
    if (error) throw new Error("Lista di partenza di prova non chiusa");
    await body(nest);
  });

/** Marco opens Oggi with the network; `installed` is the app on the phone. */
export async function openOggi(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  installed = true,
) {
  await page.clock.setFixedTime(NOW);
  if (installed) {
    await installApp(page, {
      lastLongDay: splashDayKey(NOW),
      lastVersion: APP_VERSION,
    });
  }
  await page.addInitScript(() => {
    window.sessionStorage.setItem("familynest.lens", "nest");
  });
  await nest.signIn(page, baseURL, "Marco");
  await page.goto("/oggi");
  await expect(splash(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(
    page.getByText("Scuola").filter({ visible: true }).first(),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
    timeout: 30_000,
  });
  await page.evaluate(() => document.fonts.ready);
}

/** The network goes, then the entries are on the phone as the app leaves them. */
export async function goOfflineWithQueue(page: Page, nest: CasaNest) {
  await page.context().setOffline(true);
  await seedDeposit(page, {
    queue: QUEUED.map((entry, index) => {
      const base = queuedEvent({
        householdId: nest.householdId,
        meId: nest.members.Marco!,
        createdAt: new Date(NOW.getTime() - (QUEUED.length - index) * 1000),
        title: entry.title,
      });
      const at = (time: string) => {
        const [hour, minute] = time.split(":").map(Number);
        return romeInstant(entry.day, hour!, minute!).toISOString();
      };
      return {
        ...base,
        params: {
          ...base.params,
          p_starts_at: at(entry.from),
          p_ends_at: at(entry.to),
          p_member_ids: entry.people.map((name) => nest.members[name]!),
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
