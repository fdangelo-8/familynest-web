import type { Page, Response } from "@playwright/test";
import {
  addDays,
  buildNest,
  capitalise,
  dayNumber,
  expect,
  monthName,
  romeDay,
  romeInstant,
  weekdayIndex,
  weekdayName,
  type CasaNest,
  type Day,
  type MemberSpec,
} from "./casa";

// Data of the tests of «occupato» (#1072): a throwaway Casa D'Angelo where
// Marco is the author, Laura and Nonno Pino read, and the events of the
// requirement. The days are in the future, relative to today.

export const MASKED_RPC = "**/rest/v1/rpc/get_masked_event_occurrence*";

export const SPECS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Nonno Pino", kind: "adult", color: "cobalto", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "zafferano" },
];

export async function withNest(
  run: (nest: CasaNest) => Promise<void>,
  specs: MemberSpec[] = SPECS,
): Promise<void> {
  const { nest, cleanup } = await buildNest("Casa D'Angelo", specs);
  try {
    await run(nest);
  } finally {
    await cleanup();
  }
}

/** The first Monday at least two weeks from today. */
export const MONDAY: Day = (() => {
  const start = addDays(romeDay(), 14);
  // `weekdayIndex`: 0 = Sunday, 1 = Monday.
  return addDays(start, (8 - weekdayIndex(start)) % 7);
})();
export const TUESDAY = addDays(MONDAY, 1);
export const THURSDAY = addDays(MONDAY, 3);

/** «Giovedì 14» */
export const dayHead = (day: Day) =>
  `${capitalise(weekdayName(day))} ${dayNumber(day)}`;

const TAIL_HOUR =
  "ha scelto di non mostrare che cos'è: tu vedi solo che in quell'ora non c'è.";

/** The first sentence of a timed event. */
export const timedText = (day: Day, from: string, to: string, name = "Marco") =>
  `${dayHead(day)}, dalle ${from} alle ${to}. ${name} ${TAIL_HOUR}`;

export const SMALL =
  "Se ti serve proprio quell'ora, chiediglielo: da qui non si può spostare né aprire.";

export const allDayText = (day: Day) =>
  `${dayHead(day)}, tutto il giorno. Marco ha scelto di non mostrare che cos'è: tu vedi solo che quel giorno non c'è.`;
export const ALL_DAY_SMALL =
  "Se ti serve proprio quel giorno, chiediglielo: da qui non si può spostare né aprire.";

export function allDayManyText(first: Day, last: Day): string {
  const withMonth = first.slice(0, 7) !== last.slice(0, 7);
  const name = (day: Day) =>
    `${weekdayName(day)} ${dayNumber(day)}${withMonth ? ` ${monthName(day)}` : ""}`;
  return `Da ${name(first)} a ${name(last)}, tutto il giorno. Marco ha scelto di non mostrare che cos'è: tu vedi solo che in quei giorni non c'è.`;
}
export const ALL_DAY_MANY_SMALL =
  "Se ti serve proprio uno di quei giorni, chiediglielo: da qui non si può spostare né aprire.";

export type MaskedSpec = {
  title: string;
  day: Day;
  from?: string;
  to?: string;
  /** Default: the same day */
  endDay?: Day;
  allDay?: boolean;
  visibility?: "household" | "busy" | "selected" | "private";
  members?: string[];
  viewers?: string[];
  place?: string;
  notes?: string;
  /** Weekly on the day of the week of `day`, up to this day */
  until?: Day;
};

/** Creates an event with the session of `who` (the author). Returns its id. */
export async function make(
  nest: CasaNest,
  who: string,
  spec: MaskedSpec,
): Promise<string> {
  const member = (name: string) => {
    const id = nest.members[name];
    if (!id) throw new Error(`Membro di prova sconosciuto: ${name}`);
    return id;
  };
  const at = (day: Day, time: string) => {
    const [hour, minute] = time.split(":").map(Number);
    return romeInstant(day, hour ?? 0, minute ?? 0).toISOString();
  };
  const user = nest.users[who];
  if (!user) throw new Error(`${who} non ha un account di prova`);
  const endDay = spec.endDay ?? spec.day;
  const { data, error } = await user.client.rpc("create_event", {
    p_title: spec.title,
    p_starts_at: at(spec.day, spec.from ?? "00:00"),
    p_ends_at: at(endDay, spec.to ?? "00:00"),
    p_visibility: spec.visibility ?? "busy",
    p_member_ids: (spec.members ?? [who]).map(member),
    p_viewer_ids: spec.viewers?.map(member),
    p_location: spec.place,
    p_notes: spec.notes,
    p_all_day: spec.allDay ?? false,
    p_recurrence: spec.until ? "weekly" : "none",
    p_recurrence_weekdays: spec.until
      ? [weekdayIndex(spec.day) || 7]
      : undefined,
    p_recurrence_until: spec.until,
  });
  if (error || typeof data !== "string") {
    throw new Error(`Impegno di prova non creato (${error?.code ?? "?"})`);
  }
  return data;
}

/** «Call con Acme»: Thursday 16:00–17:00, busy, of Marco, for Sofia. */
export const makeCall = (nest: CasaNest) =>
  make(nest, "Marco", {
    title: "Call con Acme",
    day: THURSDAY,
    from: "16:00",
    to: "17:00",
    members: ["Sofia"],
    place: "In videochiamata",
    notes: "Portare il preventivo",
  });

export const CALL_SECRETS = [
  "Call con Acme",
  "In videochiamata",
  "Portare il preventivo",
];

/** Documents, fetch and xhr the page receives, as text. */
export function watchAnswers(page: Page) {
  const urls: string[] = [];
  const pending: Promise<string>[] = [];
  page.on("response", (response: Response) => {
    const type = response.request().resourceType();
    if (!["document", "fetch", "xhr"].includes(type)) return;
    urls.push(response.url());
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A prefetch left behind can keep `text()` waiting for ever.
    const giveUp = new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve(""), 5000);
    });
    pending.push(
      Promise.race([response.text().catch(() => ""), giveUp]).finally(() =>
        clearTimeout(timer),
      ),
    );
  });
  return {
    urls,
    bodies: async () => (await Promise.all(pending)).join("\n"),
  };
}

export async function expectNowhere(
  page: Page,
  answers: ReturnType<typeof watchAnswers>,
  texts: string[],
) {
  const dom = await page.content();
  const network = await answers.bodies();
  // Positive control: the reading of the event is among the answers.
  expect(answers.urls.join("\n")).toContain("get_event_occurrence");
  for (const text of texts) {
    expect(dom, `DOM: ${text}`).not.toContain(text);
    expect(network, `risposte di rete: ${text}`).not.toContain(text);
  }
}
