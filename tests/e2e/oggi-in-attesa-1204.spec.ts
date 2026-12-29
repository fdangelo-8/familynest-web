import type { Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { createEvent } from "../fixtures/calendario";
import { openProfile, signOutButton, signOutDialog } from "../fixtures/profilo";
import { expectNoteStyle, secondInk } from "./second-line";
import {
  buildNest,
  dayNumber,
  weekdayName,
  type CasaNest,
  type MemberSpec,
} from "../fixtures/casa";
import {
  CREATE_EVENT,
  queuedEvent,
  readDeposit,
  refuse,
  seedDeposit,
  DB_NAME,
  TITLE,
} from "../fixtures/device-data";
import {
  at,
  chooseLens,
  d,
  ev,
  expect,
  expectAccessible,
  NOW,
  open,
  sec,
  T,
  test,
} from "../fixtures/oggi";
import { topCount } from "../fixtures/oggi-a1b";
import { asInstalledApp, comeBack } from "../fixtures/oggi-a1c";
import { splash } from "../fixtures/splash";
import {
  createThrowawayUser,
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";

// #1204, part (b) of #1199: the rows «In attesa di connessione» and the notice
// «Senza rete» in Oggi (#1199 CA-5, CA-12, CA-13, CA-23, the table of its §1,
// the rules of §2 and §4, and decision A of #1204).
//
// Data and clock of #534 §11 (Tuesday 15:52), every test with its own
// throwaway Nests. «Without network» is: page read with the network, then
// `setOffline(true)`; the entry of the queue is written after that, so that it
// is never sent.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const WAITING = "In attesa di connessione";
const WITH_QUEUE =
  "Vedi le cose com'erano alle 15:52; quello che aggiungi parte appena torna.";
const NO_QUEUE =
  "Vedi le cose com'erano alle 15:52; per aggiungere aspetta che torni.";
const SUMMARY = "La casa in una frase";

function only(project: "mobile" | "desktop", why: string) {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== project, why);
  });
}

// ------------------------------------------------------------------ helpers

type Mode = "installed" | "tab" | "shared";

/**
 * Opens Oggi (lens «Io», clock stopped at 15:52, reading of 15:52). In the
 * installed app it also waits until the frame knows who the queue belongs to.
 */
async function openOggi(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who = "Marco",
  mode: Mode = "installed",
) {
  await page.addInitScript(() => {
    window.addEventListener("offline-queue-changed", () => {
      (window as unknown as { __known: boolean }).__known = true;
    });
  });
  if (mode !== "tab") await asInstalledApp(page, NOW);
  if (mode === "shared") {
    await page
      .context()
      .addCookies([
        { name: "fn-telefono-condiviso", value: "1", url: baseURL as string },
      ]);
  }
  await open(page, baseURL, nest, who, { lens: "io", pause: false });
  if (mode !== "tab") await expect(splash(page)).toHaveCount(0);
  if (mode === "installed") {
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __known?: boolean }).__known === true,
        ),
      )
      .toBe(true);
  }
  await page.clock.pauseAt(NOW);
  const read = page.waitForResponse((response) =>
    response.url().includes("/rpc/list_calendar_events"),
  );
  await comeBack(page);
  await read;
  await page.waitForLoadState("networkidle");
}

type Waiting = {
  title?: string;
  day?: string;
  from?: string;
  to?: string;
  /** Names of the people; the author by default */
  who?: string[];
  /** Name of who wrote it; Marco by default */
  me?: string;
  householdId?: string;
  extra?: Record<string, unknown>;
};

/** An entry of the queue, by default «Dentista Tommaso» today 16:30–17:30. */
function entry(nest: CasaNest, spec: Waiting = {}) {
  const me = spec.me ?? "Marco";
  const base = queuedEvent({
    householdId: spec.householdId ?? nest.householdId,
    meId: nest.members[me]!,
    createdAt: NOW,
    title: spec.title,
  });
  const day = spec.day ?? T;
  return {
    ...base,
    params: {
      ...base.params,
      p_starts_at: at(day, spec.from ?? "16:30").toISOString(),
      p_ends_at: at(day, spec.to ?? "17:30").toISOString(),
      p_member_ids: (spec.who ?? [me]).map((name) => nest.members[name]!),
      ...spec.extra,
    },
  };
}

const queueChanged = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("offline-queue-changed")));

/** Writes the entries with raw `indexedDB` and says the queue changed. */
async function queue(page: Page, ...entries: unknown[]) {
  await seedDeposit(page, { queue: entries });
  await queueChanged(page);
}

/** Takes an entry out of the phone, as «Annulla» or a refusal would. */
async function unqueue(page: Page, id: string) {
  await page.evaluate(
    async ({ name, key }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("queue", "readwrite");
        tx.objectStore("queue").delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { name: DB_NAME, key: id },
  );
  await queueChanged(page);
}

const goOffline = (page: Page) => page.context().setOffline(true);

const today = (page: Page) => sec(page, "La giornata");
const tomorrow = (page: Page) => sec(page, "Domani");
const upcoming = (page: Page) =>
  page.getByRole("region", { name: /^I prossimi giorni/ });
const offlineNotice = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Senza rete." });
const rowName = (time: string, title = TITLE) =>
  `${time}, ${title}, ${WAITING}`;
const waiting = (page: Page, time: string, title = TITLE) =>
  page.getByRole("group", { name: rowName(time, title), exact: true });
const titles = (page: Page) => today(page).locator(".riga-impegno__titolo");

const capital = (text: string) =>
  text.charAt(0).toLocaleUpperCase("it-IT") + text.slice(1);

// ------------------------------------------------------- invited and starter

const GIULIA: MemberSpec = {
  name: "Giulia",
  kind: "adult",
  color: "pomodoro",
  account: true,
};

async function withGiulia(
  body: (nest: CasaNest, owner: ThrowawayUser) => Promise<void>,
) {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  const { nest, cleanup } = await buildNest("Casa di Giulia", [GIULIA]);
  try {
    await body(nest, nest.users["Giulia"]!);
  } finally {
    await cleanup();
  }
}

/** An adult who joins Giulia's Nest with an invitation, as in the real flow. */
async function joinByInvite(
  nest: CasaNest,
  owner: ThrowawayUser,
  name: string,
): Promise<ThrowawayUser> {
  const member = await owner.admin
    .from("household_members")
    .insert({
      household_id: nest.householdId,
      kind: "adult",
      name,
      color: "salvia",
    })
    .select("id")
    .single();
  if (member.error || !member.data) throw new Error("Membro non aggiunto");
  nest.members[name] = member.data.id as string;
  const invitation = await owner.admin
    .from("invitations")
    .insert({
      household_id: nest.householdId,
      member_id: nest.members[name]!,
      invited_by_member_id: nest.members["Giulia"]!,
    })
    .select("token")
    .single();
  if (invitation.error || !invitation.data) throw new Error("Invito mancato");
  const user = await createThrowawayUser(name);
  const accepted = await user.client.rpc("accept_invitation_with_color", {
    p_token: invitation.data.token as string,
    p_color: "salvia",
  });
  if (accepted.error) {
    await user.remove();
    throw new Error("Invito di prova non accettato");
  }
  nest.users[name] = user;
  return user;
}

/** A calendar of the fake provider: the first step of the starter list. */
async function linkCalendar(nest: CasaNest, owner: ThrowawayUser) {
  const memberId = nest.members["Giulia"]!;
  const account = await owner.admin
    .from("calendar_accounts")
    .insert({
      household_id: nest.householdId,
      member_id: memberId,
      provider: "google",
      provider_account_id: "giulia-finto",
      email: "giulia.finto@example.test",
      credentials_ciphertext: `v1:${"A".repeat(40)}`,
      is_fake: true,
    })
    .select("id")
    .single();
  if (account.error || !account.data) throw new Error("Account non collegato");
  const calendar = await owner.admin.from("external_calendars").insert({
    household_id: nest.householdId,
    member_id: memberId,
    account_id: account.data.id,
    provider_calendar_id: "personale",
    name: "Personale",
    is_primary: true,
    is_enabled: true,
  });
  if (calendar.error) throw new Error("Calendario non collegato");
}

// ---------------------------------------------------------- CA-5: no queue

test.describe("senza coda", () => {
  for (const mode of ["tab", "shared"] as const) {
    const where = mode === "tab" ? "scheda del browser" : "telefono condiviso";
    test(`CA-5 (#1199): ${where}: «per aggiungere aspetta che torni» e nessuna riga in attesa`, async ({
      page,
      baseURL,
      casa,
    }) => {
      // Fills the evening: no «Liberi insieme» among the counted rows.
      await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "23:00" });
      await openOggi(page, baseURL, casa, "Marco", mode);
      await goOffline(page);
      await expect(offlineNotice(page)).toContainText(NO_QUEUE);
      await expect(offlineNotice(page)).not.toContainText("parte appena torna");

      await seedDeposit(page, {
        queue: [
          entry(casa),
          entry(casa, { day: d(1), title: "Visita" }),
          entry(casa, { day: d(2), title: "Controllo" }),
        ],
      });
      expect((await readDeposit(page)).queue).toHaveLength(3);
      await queueChanged(page);

      await expect(today(page)).toContainText("Yoga");
      await expect(topCount(page, "1 impegno")).toBeVisible();
      await expect(page.getByText(WAITING)).toHaveCount(0);
      for (const title of [TITLE, "Visita", "Controllo"]) {
        await expect(page.getByText(title)).toHaveCount(0);
      }
      await expect(offlineNotice(page)).toContainText(NO_QUEUE);
    });
  }
});

// ------------------------------------------------------------- with a queue

test.describe("app installata, con la coda", () => {
  test("#1199 §4: l'avviso dice «quello che aggiungi parte appena torna» e la voce in attesa compare in «La giornata»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    await expect(offlineNotice(page)).toContainText("Senza rete.");
    await expect(offlineNotice(page)).toContainText(WITH_QUEUE);
    await expect(offlineNotice(page)).not.toContainText("aspetta che torni");
    await queue(page, entry(casa));
    await expect(
      today(page).getByRole("group", { name: rowName("16:30"), exact: true }),
    ).toBeVisible();
    await expect(offlineNotice(page)).toContainText(WITH_QUEUE);
  });

  test("CA-12 (#1199): una voce alle 16:30 sta dopo le righe che iniziano prima, a parità d'ora dopo le salvate, e conta in «3 impegni» e «restano 3 impegni»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Palestra", from: "09:00", to: "10:00" });
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    // Fills the evening: no «Liberi insieme» among the counted rows.
    await ev(casa, "Marco", { title: "Cena", from: "19:30", to: "23:00" });
    await openOggi(page, baseURL, casa);
    await expect(topCount(page, "2 impegni")).toBeVisible();
    await expect(today(page)).toContainText("restano 2 impegni");
    await goOffline(page);
    await queue(page, entry(casa));

    const row = today(page).getByRole("group", {
      name: rowName("16:30"),
      exact: true,
    });
    await expect(row).toContainText(WAITING);
    await expect(titles(page)).toHaveText(["Palestra", TITLE, "Yoga", "Cena"]);
    await expect(topCount(page, "3 impegni")).toBeVisible();
    await expect(today(page)).toContainText("restano 3 impegni");
  });

  test("#1199 §2: a parità d'ora la riga in attesa sta dopo quella salvata", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", {
      title: "Ritiro pacco",
      from: "16:30",
      to: "17:00",
    });
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    await queue(page, entry(casa));
    await expect(waiting(page, "16:30")).toBeVisible();
    await expect(
      titles(page).filter({ hasNotText: "Liberi insieme" }),
    ).toHaveText(["Ritiro pacco", TITLE]);
  });

  test("CA-13 (#1199): una voce delle 09:00, già passata, ha la stessa classe di riga passata delle altre", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Palestra", from: "07:00", to: "08:00" });
    await openOggi(page, baseURL, casa);
    const past = today(page).locator(".riga-impegno").filter({
      hasText: "Palestra",
    });
    await expect(past).toHaveClass(/riga-impegno--passata/);
    const pastClass = (await past.getAttribute("class"))!;
    await goOffline(page);
    await queue(page, entry(casa, { from: "09:00", to: "10:00" }));
    // Times of the page have no leading zero.
    await expect(waiting(page, "9:00")).toHaveAttribute("class", pastClass);
  });

  test("#1199 §2: la riga in attesa conta per «Liberi insieme» di stasera come un impegno salvato", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Palestra", from: "09:00", to: "10:00" });
    await openOggi(page, baseURL, casa);
    await expect(today(page)).toContainText("Liberi insieme");
    await goOffline(page);
    await queue(page, entry(casa, { from: "18:00", to: "23:00" }));
    await expect(waiting(page, "18:00")).toBeVisible();
    await expect(today(page)).not.toContainText("Liberi insieme");
  });

  test("#1199 §2: la voce tolta dal telefono sparisce dalla pagina e dai conti", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "23:00" });
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    const written = entry(casa);
    await queue(page, written);
    await expect(waiting(page, "16:30")).toBeVisible();
    await expect(topCount(page, "2 impegni")).toBeVisible();
    await unqueue(page, written.id);
    await expect(waiting(page, "16:30")).toHaveCount(0);
    await expect(today(page)).not.toContainText(TITLE);
    await expect(topCount(page, "1 impegno")).toBeVisible();
  });

  test("#1199 §2: tornata la rete la riga in attesa diventa la riga vera, mai due e mai un vuoto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    await queue(page, entry(casa));
    await expect(waiting(page, "16:30")).toBeVisible();
    // Rows with the title in «La giornata», at every change of the page.
    await page.evaluate((title) => {
      const seen: number[] = [];
      (window as unknown as { __seen: number[] }).__seen = seen;
      const count = () =>
        seen.push(
          [...document.querySelectorAll(".riga-impegno")].filter(
            (row) =>
              row.closest("section")?.querySelector(".testa-giornata") &&
              row.textContent?.includes(title),
          ).length,
        );
      count();
      new MutationObserver(count).observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }, TITLE);
    await page.context().setOffline(false);

    await expect(
      today(page).getByRole("link", { name: new RegExp(TITLE) }),
    ).toHaveCount(1);
    await expect(page.getByText(WAITING)).toHaveCount(0);
    const seen = await page.evaluate(
      () => (window as unknown as { __seen: number[] }).__seen,
    );
    expect([...new Set(seen)]).toEqual([1]);
    const { data } = await casa.users["Marco"]!.admin.from("events")
      .select("title")
      .eq("household_id", casa.householdId);
    expect(data).toEqual([{ title: TITLE }]);
  });

  test("#1199, isolamento: le voci di un altro Nest o di un altro adulto non compaiono in Oggi", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    await queue(
      page,
      entry(casa),
      entry(casa, {
        title: "Riunione B",
        householdId: bianchi.householdId,
        who: ["Marco"],
      }),
      entry(casa, { title: "Visita Laura", me: "Laura", who: ["Marco"] }),
      entry(casa, {
        title: "Domani di Laura",
        day: d(1),
        me: "Laura",
        who: ["Marco"],
      }),
    );
    await expect(waiting(page, "16:30")).toBeVisible();
    for (const title of ["Riunione B", "Visita Laura", "Domani di Laura"]) {
      await expect(page.getByText(title)).toHaveCount(0);
    }
  });

  test("CA-23 (#1199): con avviso e riga in attesa axe non trova violazioni e la riga si chiama «16:00, Dentista Tommaso, In attesa di connessione»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    await queue(
      page,
      entry(casa, { from: "16:00", to: "17:00" }),
      entry(casa, { day: d(1), title: "Visita", from: "10:00", to: "11:00" }),
    );
    const row = waiting(page, "16:00");
    await expect(row).toBeVisible();
    await expect(row).toHaveAccessibleName(
      "16:00, Dentista Tommaso, In attesa di connessione",
    );
    await expect(row.locator("a, button, [tabindex]")).toHaveCount(0);
    expect(
      await row.evaluate((element) => ({
        tag: element.tagName,
        tab: element.getAttribute("tabindex"),
        inLink: element.closest("a, button") !== null,
      })),
    ).toEqual({ tag: "DIV", tab: null, inLink: false });
    await expect(waiting(page, "10:00", "Visita")).toBeVisible();
    await expect(offlineNotice(page)).toContainText(WITH_QUEUE);
    await expectAccessible(page, "Oggi senza rete con voci in attesa");
  });
});

// ------------------------------------------------- table of §1, on the phone

test.describe("«La giornata» e «Domani» (telefono)", () => {
  only("mobile", "«Domani» c'è solo sul telefono");

  test("#1199 §1 e stati vuoti: con una voce oggi e una domani non c'è più «giornata libera» né «Domani è libero»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    const empty = page.getByRole("heading", {
      name: "Oggi è una giornata libera",
    });
    await expect(empty).toBeVisible();
    await expect(tomorrow(page)).toContainText("Domani è libero");

    await queue(
      page,
      entry(casa),
      entry(casa, { day: d(1), title: "Visita", from: "10:00", to: "11:00" }),
    );
    await expect(
      today(page).getByRole("group", { name: rowName("16:30"), exact: true }),
    ).toBeVisible();
    await expect(
      tomorrow(page).getByRole("group", {
        name: rowName("10:00", "Visita"),
        exact: true,
      }),
    ).toBeVisible();
    await expect(empty).toHaveCount(0);
    await expect(tomorrow(page)).not.toContainText("Domani è libero");
    await expect(tomorrow(page)).toContainText("1 impegno");
    // Today and tomorrow do not mix.
    await expect(today(page)).not.toContainText("Visita");
    await expect(tomorrow(page)).not.toContainText(TITLE);
  });

  // Whoever wrote an event is involved in it: «Io» shows it, waiting or saved.
  test("#1199 §1 e lente: una voce per Tommaso si vede con «Io» e con «Nest», come l'impegno salvato con le stesse persone", async ({
    page,
    baseURL,
    casa,
  }) => {
    for (const [day, title] of [
      [T, "Calcio salvato"],
      [d(1), "Piscina salvata"],
    ] as const) {
      await ev(casa, "Marco", {
        title,
        day,
        from: "17:00",
        to: "18:00",
        members: ["Tommaso"],
      });
    }
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    await queue(
      page,
      entry(casa, { who: ["Tommaso"] }),
      entry(casa, {
        day: d(1),
        title: "Visita",
        from: "10:00",
        to: "11:00",
        who: ["Tommaso"],
      }),
    );
    for (const lens of ["Io", "Nest"] as const) {
      await chooseLens(page, lens);
      await expect(waiting(page, "16:30")).toBeVisible();
      await expect(today(page)).toContainText("Calcio salvato");
      await expect(waiting(page, "10:00", "Visita")).toBeVisible();
      await expect(tomorrow(page)).toContainText("Piscina salvata");
    }
  });
});

// ------------------------------------------------ decision A, on the computer

test.describe("«I prossimi giorni» (computer)", () => {
  only("desktop", "«I prossimi giorni» c'è solo sul computer");

  test("#1204 decisione A: le voci oltre domani compaiono in «I prossimi giorni», nel loro giorno, fino al settimo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openOggi(page, baseURL, casa);
    await goOffline(page);
    await expect(upcoming(page)).toContainText(
      "Niente in programma nei prossimi giorni.",
    );
    await queue(
      page,
      entry(casa, { day: d(2), title: "Visita", from: "10:00", to: "11:00" }),
      entry(casa, { day: d(7), title: "Gita", from: "09:00", to: "10:00" }),
      entry(casa, { day: d(8), title: "Troppo lontano" }),
    );
    for (const [day, time, title] of [
      [d(2), "10:00", "Visita"],
      [d(7), "9:00", "Gita"],
    ] as const) {
      const block = upcoming(page)
        .locator(":scope > div")
        .filter({
          has: page.getByRole("heading", {
            name: `${capital(weekdayName(day))} ${dayNumber(day)}`,
            exact: true,
          }),
        });
      await expect(
        block.getByRole("group", { name: rowName(time, title), exact: true }),
      ).toBeVisible();
    }
    await expect(page.getByText("Troppo lontano")).toHaveCount(0);
  });

  test("#1204 decisione A: per chi è entrato con un invito una voce oltre domani conta in «Liberi insieme»", async ({
    page,
    baseURL,
  }) => {
    await withGiulia(async (nest, owner) => {
      const bea = await joinByInvite(nest, owner, "Bea");
      try {
        // Today and the two days after are busy: the first free evening is d(3).
        for (const day of [T, d(1), d(2)]) {
          await ev(nest, "Giulia", {
            title: "Turno",
            day,
            from: "18:00",
            to: "23:00",
          });
        }
        await openOggi(page, baseURL, nest, "Bea");
        const summary = sec(page, SUMMARY);
        const free = (day: string) =>
          `${capital(weekdayName(day))} sera siete liberi insieme.`;
        await expect(summary).toContainText(free(d(3)));
        await goOffline(page);
        await queue(
          page,
          entry(nest, { day: d(3), me: "Bea", from: "18:00", to: "23:00" }),
        );
        await expect(
          upcoming(page).getByRole("group", {
            name: rowName("18:00"),
            exact: true,
          }),
        ).toBeVisible();
        await expect(summary).toContainText(free(d(4)));
        await expect(summary).not.toContainText(free(d(3)));
      } finally {
        await bea.remove();
      }
    });
  });
});

// ----------------------------------------- #1217: the second line in «nota»

const SWIM_SECOND = "La porta Laura, la riprendi tu";

/** «Nuoto Sofia», today 17:00: a saved row with a second line. */
const swim = (nest: CasaNest) =>
  createEvent(nest, "Marco", {
    title: "Nuoto Sofia",
    day: T,
    from: "17:00",
    to: "18:30",
    participants: ["Sofia"],
    escort: "Laura",
    pickup: "Marco",
  });

const waitingLine = (page: Page) =>
  waiting(page, "16:30").getByText(WAITING, { exact: true });
const swimLine = (page: Page) =>
  today(page).getByText(SWIM_SECOND, { exact: true });

/** Oggi without network, «Nuoto Sofia» saved and «Dentista Tommaso» waiting. */
async function openWaitingAndSwim(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  spec: Waiting = {},
) {
  await swim(nest);
  await openOggi(page, baseURL, nest);
  await goOffline(page);
  const written = entry(nest, spec);
  await queue(page, written);
  await expect(waiting(page, "16:30")).toBeVisible();
  return written;
}

test.describe("stile della riga in attesa (#1217)", () => {
  test("CA-1 (#1217): in Oggi «In attesa di connessione» ha 13px, 18px, 400 e inchiostro-2 come la seconda riga di «Nuoto Sofia»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openWaitingAndSwim(page, baseURL, casa);
    await expectNoteStyle(page, waitingLine(page), swimLine(page));
  });

  test("CA-3 (#1217): in tema scuro i quattro valori coincidono ancora", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openWaitingAndSwim(page, baseURL, casa);
    const light = await secondInk(page);
    await page.emulateMedia({ colorScheme: "dark" });
    // Positive control: the theme really changed.
    await expect.poll(() => secondInk(page)).not.toBe(light);
    await expectNoteStyle(page, waitingLine(page), swimLine(page));
  });

  test("CA-4 (#1217): la seconda riga è solo il testo, senza icone; la riga non si tocca e il nome non cambia", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openWaitingAndSwim(page, baseURL, casa);
    const row = waiting(page, "16:30");
    const line = waitingLine(page);
    await expect(line).toHaveText(WAITING);
    await expect(line.locator("*")).toHaveCount(0);
    await expect(row.locator(".riga-impegno__testo")).toHaveText(
      `${TITLE}${WAITING}`,
    );
    await expect(
      row.locator(".riga-impegno__testo").locator("svg, .icona"),
    ).toHaveCount(0);
    await expect(row.locator("a, button, [tabindex]")).toHaveCount(0);
    expect(
      await row.evaluate((element) => ({
        tab: element.getAttribute("tabindex"),
        inLink: element.closest("a, button") !== null,
      })),
    ).toEqual({ tab: null, inLink: false });
    await expect(row).toHaveAccessibleName(
      "16:30, Dentista Tommaso, In attesa di connessione",
    );
  });

  // The notice «Senza rete» leaves with the network and moves the whole page:
  // the position of the row is taken from the top of «La giornata».
  test("CA-5 (#1217): quando l'impegno parte la riga resta alta uguale e nello stesso posto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Palestra", from: "09:00", to: "10:00" });
    await openWaitingAndSwim(page, baseURL, casa, {
      who: ["Tommaso"],
      extra: { p_escort_member_id: casa.members.Laura! },
    });
    const row = today(page).locator(".riga-impegno").filter({ hasText: TITLE });
    const place = async () => {
      const box = (await row.boundingBox())!;
      const section = (await today(page).boundingBox())!;
      return { height: box.height, top: box.y - section.y };
    };
    await waitForAnimationsToEnd(page);
    const before = await place();

    await page.context().setOffline(false);
    const saved = today(page).getByRole("link", { name: new RegExp(TITLE) });
    await expect(saved).toHaveCount(1);
    await expect(page.getByText(WAITING)).toHaveCount(0);
    // A real second line, on one line only.
    const second = saved.locator(".riga-impegno__seconda");
    await expect(second).toHaveText("La porta Laura");
    await expect
      .poll(async () => (await second.boundingBox())!.height)
      .toBeLessThanOrEqual(19);
    await expect
      .poll(async () => {
        const after = await place();
        return Math.max(
          Math.abs(after.height - before.height),
          Math.abs(after.top - before.top),
        );
      })
      .toBeLessThanOrEqual(1);
  });

  test("CA-6 (#1217): se create_event risponde 500 la riga resta in attesa, stesso stile, senza rotelle né testi in più", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openWaitingAndSwim(page, baseURL, casa);
    try {
      await page.route(CREATE_EVENT, (route) => refuse(route, 500, "XX000"));
      const refused = page.waitForResponse(
        (response) =>
          response.url().includes("/rest/v1/rpc/create_event") &&
          response.request().method() === "POST" &&
          response.status() === 500,
      );
      await page.context().setOffline(false);
      await refused;
      await page.waitForLoadState("networkidle");

      const row = waiting(page, "16:30");
      await expect(row).toBeVisible();
      await expect(row.locator(".riga-impegno__testo")).toHaveText(
        `${TITLE}${WAITING}`,
      );
      await expect(
        row.locator('[role="progressbar"], [aria-busy="true"]'),
      ).toHaveCount(0);
      await expect(
        row.locator(".riga-impegno__testo").locator("svg, .icona"),
      ).toHaveCount(0);
      await expectNoteStyle(page, waitingLine(page), swimLine(page));
      expect((await readDeposit(page)).queue).toHaveLength(1);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-7 (#1217): uscito Marco, un adulto di un altro Nest sullo stesso telefono non vede la sua riga in attesa", async ({
    page,
    context,
    baseURL,
    casa,
    bianchi,
  }) => {
    await casa.signIn(page, baseURL, "Marco");
    await openProfile(page);
    await seedDeposit(page, { queue: [entry(casa)] });
    // Positive control: the entry is on the phone before Marco leaves.
    expect((await readDeposit(page)).queue).toHaveLength(1);
    await signOutButton(page).click();
    await signOutDialog(page)
      .getByRole("button", { name: "Esci", exact: true })
      .click();
    await expect(page).toHaveURL(/\/accesso/, { timeout: 20_000 });
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    await page.close();

    // Same browser, so same database of the phone.
    const phone = await context.newPage();
    await openOggi(phone, baseURL, bianchi, "Paolo");
    await goOffline(phone);
    await expect(offlineNotice(phone)).toContainText(WITH_QUEUE);
    await readDeposit(phone);
    await expect(phone.getByText(WAITING)).toHaveCount(0);
    await expect(phone.getByText(TITLE)).toHaveCount(0);
  });
});

// ------------------------------------------------------------- starter list

test.describe("lista di partenza", () => {
  test("#1204: una voce in attesa non spunta «impegno» e non chiude la lista di partenza", async ({
    page,
    baseURL,
  }) => {
    await withGiulia(async (nest, owner) => {
      // Every other step is done: only the event of this week is missing.
      await linkCalendar(nest, owner);
      await nest.shopping("Giulia", ["Latte"]);
      const completions: string[] = [];
      page.on("request", (request) => {
        if (request.url().includes("complete_starter_list")) {
          completions.push(request.method());
        }
      });
      await openOggi(page, baseURL, nest, "Giulia");
      const list = sec(page, "Tre cose per partire bene");
      await expect(list).toContainText("2 di 3");
      await goOffline(page);
      await queue(page, entry(nest, { me: "Giulia" }));
      await expect(waiting(page, "16:30")).toBeVisible();
      await expect(list).toContainText("2 di 3");
      await expect(
        list.getByRole("link", {
          name: "Aggiungi un impegno di questa settimana, da fare",
        }),
      ).toBeVisible();
      await expect(list).not.toContainText("Tutto pronto");
      expect(completions).toEqual([]);
      const { data, error } = await owner.admin
        .from("households")
        .select("starter_list_completed_at")
        .eq("id", nest.householdId)
        .single();
      expect(error).toBeNull();
      expect(data?.starter_list_completed_at).toBeNull();
    });
  });
});
