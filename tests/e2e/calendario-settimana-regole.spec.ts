import { expect, test } from "@playwright/test";
import {
  keyEvents,
  type KeyedEvent,
  type Member,
} from "../../src/components/calendario/model";
import {
  describeFilter,
  describeWhoForText,
  describeWhoForTitle,
  effectiveChosen,
  toggleChosen,
} from "../../src/components/calendario-filtro/model";
import {
  buildLanes,
  buildWeek,
  defaultLaneDay,
  withInitials,
  weekArrangement,
  type DayItem,
  type DayModel,
  type EventRow,
} from "../../src/components/settimana/model";
import {
  DEFAULT_OPTIONS,
  buildMessage,
  lowerFirst,
  optionsSummary,
  weekChoices,
} from "../../src/components/settimana-messaggio/model";
import { involves } from "../../src/components/calendario/involvement";
import { formatTripPhrase } from "../../src/lib/calendar";
import { fromFieldValues } from "../../src/lib/datetime";
import type {
  EventOverlap,
  FullEvent,
  MaskedEvent,
} from "../../src/lib/household-events";

// Pure rules of Calendario · Settimana and of the message (#537, §1–§5 and
// the data of §8). No browser: the functions are read as they are.

const WEEK = "2027-06-07";
const TODAY = "2027-06-09";
const NOW = fromFieldValues(TODAY, "15:52").getTime();

const marco: Member = {
  id: "marco",
  name: "Marco",
  color: "pomodoro",
  kind: "adult",
};
const laura: Member = {
  id: "laura",
  name: "Laura",
  color: "glicine",
  kind: "adult",
};
const sofia: Member = {
  id: "sofia",
  name: "Sofia",
  color: "salvia",
  kind: "child",
};
const tommaso: Member = {
  id: "tommaso",
  name: "Tommaso",
  color: "cobalto",
  kind: "child",
};
const biscotto: Member = {
  id: "biscotto",
  name: "Biscotto",
  color: "zafferano",
  kind: "pet",
};
const miele: Member = {
  id: "miele",
  name: "Miele",
  color: "cannella",
  kind: "pet",
};
const members = [marco, laura, sofia, tommaso, biscotto, miele];
const people = withInitials(members);
const ROSTER = members.map((member) => member.id);

const at = (day: number, time: string) =>
  fromFieldValues(
    `2027-06-${String(day).padStart(2, "0")}`,
    time,
  ).toISOString();

function full(
  id: string,
  day: number,
  from: string,
  to: string,
  title: string,
  memberIds: string[],
  extra: Partial<FullEvent> = {},
): FullEvent {
  return {
    masked: false,
    id,
    startsAt: at(day, from),
    endsAt: at(day, to),
    visibility: "household",
    authorMemberId: "marco",
    title,
    location: null,
    escortMemberId: null,
    memberIds,
    pickupMemberId: null,
    escortUndecided: false,
    pickupUndecided: false,
    allDay: false,
    ...extra,
  };
}

function masked(
  day: number,
  from: string,
  to: string,
  author: string,
): MaskedEvent {
  return {
    masked: true,
    startsAt: at(day, from),
    endsAt: at(day, to),
    visibility: "busy",
    authorMemberId: author,
  };
}

// The 14 rows Marco sees (§8; the private row 14 never arrives).
const EVENTS: KeyedEvent[] = keyEvents([
  full("e1", 7, "10:00", "11:00", "Spesa grande", ["marco"]),
  full("e2", 7, "18:00", "19:00", "Corso di inglese", ["laura"], {
    authorMemberId: "laura",
  }),
  full("e3", 9, "08:10", "12:30", "Scuola", ["sofia", "tommaso"], {
    escortMemberId: "laura",
  }),
  full("e4", 9, "09:30", "11:00", "Riunione di progetto", ["marco"], {
    location: "Milano",
  }),
  full("e5", 9, "12:30", "14:00", "Pranzo con Chiara", ["laura"]),
  masked(9, "15:00", "16:00", "laura"),
  full("e7", 9, "17:00", "18:30", "Nuoto Sofia", ["sofia"], {
    escortMemberId: "laura",
    pickupMemberId: "marco",
  }),
  full("e8", 10, "17:00", "18:00", "Danza Sofia", ["sofia"], {
    escortUndecided: true,
  }),
  full("e9", 10, "17:00", "18:30", "Commercialista", ["marco"]),
  full("e10", 10, "18:00", "19:00", "Calcio Tommaso", ["tommaso"], {
    escortMemberId: "marco",
  }),
  full("e11", 11, "09:00", "10:00", "Colloquio di lavoro", ["marco"], {
    visibility: "busy",
  }),
  masked(11, "15:00", "16:00", "laura"),
  full("e13", 12, "10:00", "11:00", "Toelettatura Biscotto", ["biscotto"]),
  full("e15", 13, "00:00", "23:59", "Giornata al mare", ["marco"], {
    allDay: true,
  }),
]);

// Marco's two rows of Thursday overlap (the same person in both).
const OVERLAPS: EventOverlap[] = [
  {
    memberId: "marco",
    day: "2027-06-10",
    eventId: "e9",
    startsAt: at(10, "17:00"),
    endsAt: at(10, "18:30"),
    masked: false,
  },
  {
    memberId: "marco",
    day: "2027-06-10",
    eventId: "e10",
    startsAt: at(10, "18:00"),
    endsAt: at(10, "19:00"),
    masked: false,
  },
];

function week(chosen: string[] = []) {
  return buildWeek({
    weekKey: WEEK,
    events: EVENTS,
    overlaps: OVERLAPS,
    members: people,
    meId: "marco",
    chosen,
    todayKey: TODAY,
    nowMs: NOW,
  });
}

const rowsOf = (day: DayModel): EventRow[] =>
  day.items.flatMap((item: DayItem): EventRow[] =>
    item.kind === "event"
      ? [item]
      : item.kind === "sovrapposti"
        ? item.rows
        : [],
  );
const allRows = (chosen: string[] = []) =>
  week(chosen).days.flatMap((day) => rowsOf(day));
const titleOf = (title: string, chosen: string[] = []) =>
  allRows(chosen).find((row) => row.title === title);

test.describe("filtro: chi c'entra e i tocchi", () => {
  test("CA-2, CA-3: con «Tutti» il tocco sceglie solo quella persona, poi aggiunge e toglie; tutti o nessuno è «Tutti»", () => {
    let chosen = toggleChosen([], "laura", ROSTER);
    expect(chosen).toEqual(["laura"]);
    chosen = toggleChosen(chosen, "marco", ROSTER);
    expect(chosen).toEqual(["marco", "laura"]);
    chosen = toggleChosen(chosen, "marco", ROSTER);
    chosen = toggleChosen(chosen, "laura", ROSTER);
    expect(chosen).toEqual([]);
    // Everybody one by one is «Tutti».
    let all: string[] = [];
    for (const id of ROSTER) all = toggleChosen(all, id, ROSTER);
    expect(all).toEqual([]);
    // Somebody who left the Nest goes out of the filter in silence.
    expect(effectiveChosen(["laura", "ghost"], ROSTER)).toEqual(["laura"]);
    expect(effectiveChosen(["ghost"], ROSTER)).toEqual([]);
  });

  test("CA-1, CA-2, CA-5, CA-18: la descrizione sotto il filtro", () => {
    const d = (chosen: string[], mode: "elenco" | "corsie" = "elenco") =>
      describeFilter(people, chosen, "marco", mode);
    expect(d([])).toBe("Tutti e sei, in elenco");
    expect(d([], "corsie")).toBe("Tutti e sei, a corsie");
    expect(d(["laura"])).toBe("Solo Laura, in elenco");
    expect(d(["marco"])).toBe("Solo tu, in elenco");
    expect(d(["marco", "laura"])).toBe("Tu e Laura, in elenco");
    expect(d(["laura", "sofia"])).toBe("Laura e Sofia, in elenco");
    expect(d(["marco", "laura", "sofia"])).toBe("Tu, Laura e Sofia, in elenco");
    expect(d(["laura", "sofia", "tommaso"])).toBe(
      "Laura, Sofia e Tommaso, in elenco",
    );
    expect(d(["marco", "laura", "sofia", "tommaso"])).toBe(
      "In quattro, in elenco",
    );
    expect(d(["biscotto"])).toBe("Solo Biscotto, in elenco");
    expect(describeFilter(people.slice(0, 1), [], "marco", "elenco")).toBe(
      "Solo tu, in elenco",
    );
    expect(describeFilter(people.slice(0, 2), [], "marco", "elenco")).toBe(
      "Tutti e due, in elenco",
    );
  });

  test("CA-32: i testi del vuoto con un filtro", () => {
    expect(describeWhoForTitle(people, ["miele"], "marco")).toBe("Miele");
    expect(describeWhoForTitle(people, ["marco"], "marco")).toBe("te");
    expect(describeWhoForTitle(people, ["marco", "laura"], "marco")).toBe(
      "tutti e due",
    );
    expect(
      describeWhoForTitle(people, ["marco", "laura", "sofia"], "marco"),
    ).toBe("tutti e tre");
    expect(describeWhoForText(people, ["marco", "laura"], "marco")).toBe(
      "te e Laura",
    );
    expect(describeWhoForText(people, ["miele"], "marco")).toBe("Miele");
  });

  test("§1: chi ha scritto un impegno senza esserci dentro non c'entra; chi lo riprende sì", () => {
    const calcio = EVENTS.find((e) => !e.masked && e.id === "e10")!;
    expect(involves(calcio, "tommaso")).toBe(true);
    expect(involves(calcio, "marco")).toBe(true); // porta
    expect(involves(calcio, "laura")).toBe(false);
    const nuoto = EVENTS.find((e) => !e.masked && e.id === "e7")!;
    expect(involves(nuoto, "marco")).toBe(true); // riprende
    const byMarcoForSofia = full("x", 8, "10:00", "11:00", "Dentista", [
      "sofia",
    ]);
    expect(involves(byMarcoForSofia, "marco")).toBe(false);
    // Without people the author is in it; «Da decidere» lets nobody in.
    const alone = full("y", 8, "10:00", "11:00", "Commissione", [], {
      escortUndecided: true,
    });
    expect(involves(alone, "marco")).toBe(true);
    expect(involves(alone, "laura")).toBe(false);
    // The masked row: only its author.
    const busy = EVENTS.find((e) => e.masked)!;
    expect(involves(busy, "laura")).toBe(true);
    expect(involves(busy, "marco")).toBe(false);
  });
});

test.describe("elenco", () => {
  test("CA-10: le intestazioni dei giorni", () => {
    expect(week().days.map((day) => day.info)).toEqual([
      "2 impegni, finiti",
      "niente in programma",
      "oggi, resta 1 impegno",
      "3 impegni",
      "2 impegni",
      "1 impegno",
      "1 impegno",
    ]);
    expect(week().days.map((day) => day.heading)).toEqual([
      "Lunedì 7",
      "Martedì 8",
      "Mercoledì 9",
      "Giovedì 10",
      "Venerdì 11",
      "Sabato 12",
      "Domenica 13",
    ]);
    // The past day with rows is a button, the empty one is not.
    const days = week().days;
    expect(days[0]).toMatchObject({ closed: true, expandable: true });
    expect(days[1]).toMatchObject({ closed: true, expandable: false });
    expect(days[2]).toMatchObject({ closed: false, expandable: false });
    expect(days.reduce((sum, day) => sum + day.count, 0)).toBe(14);
  });

  test("CA-12, CA-13, CA-16: la seconda riga, la riga mascherata, «Tutto il giorno»", () => {
    const second = (title: string) => titleOf(title)?.second;
    expect(second("Riunione di progetto")).toBe("Tu, fino alle 11:00");
    expect(second("Pranzo con Chiara")).toBe("Laura, fino alle 14:00");
    expect(second("Scuola")).toBe("Li ha portati Laura");
    expect(second("Nuoto Sofia")).toBe("La porta Laura, la riprendi tu");
    expect(second("Danza Sofia")).toBe("Chi la porta è da decidere");
    expect(second("Calcio Tommaso")).toBe("La porti tu");
    expect(JSON.stringify(allRows())).not.toContain("Milano");
    const locked = allRows().filter((row) => row.masked);
    expect(locked.map((row) => row.title)).toEqual([
      "Laura ha un impegno",
      "Laura ha un impegno",
    ]);
    expect(locked[0]).toMatchObject({ second: "Fino alle 16:00", href: null });
    expect(locked[0]?.accessibleName).toBe(
      "Laura ha un impegno, dalle 15:00 alle 16:00",
    );
    const sea = titleOf("Giornata al mare")!;
    expect(sea.time).toBeNull();
    expect(sea.allDay).toBe(true);
    // The row opens the detail of its day.
    expect(titleOf("Nuoto Sofia")?.href).toContain("giorno=2027-06-09");
  });

  test("CA-4, CA-5: il filtro lascia le righe in cui la persona c'entra", () => {
    const titles = (chosen: string[]) =>
      allRows(chosen)
        .filter((row) => !row.masked)
        .map((row) => row.title);
    const marcoLaura = titles(["marco", "laura"]);
    expect(marcoLaura).toContain("Spesa grande");
    expect(marcoLaura).toContain("Calcio Tommaso");
    expect(marcoLaura).toContain("Giornata al mare");
    expect(marcoLaura).not.toContain("Danza Sofia");
    expect(marcoLaura).not.toContain("Toelettatura Biscotto");
    expect(allRows(["marco", "laura"])).toHaveLength(12);
    expect(titles(["biscotto"])).toEqual(["Toelettatura Biscotto"]);
    expect(week(["miele"]).visibleCount).toBe(0);
    expect(week(["miele"]).totalCount).toBe(14);
  });

  test("CA-6: i pallini della riga, con e senza filtro", () => {
    const dots = (chosen: string[]) =>
      titleOf("Scuola", chosen)?.dots.map((dot) => dot.name);
    expect(dots([])).toEqual(["Sofia", "Tommaso", "Laura"]);
    expect(dots(["marco", "laura"])).toEqual(["Laura", "Sofia", "Tommaso"]);
    // The letters: «Mi» for Miele, because Marco was first.
    expect(people.find((p) => p.id === "miele")?.initials).toBe("Mi");
    expect(people.find((p) => p.id === "marco")?.initials).toBe("M");
  });

  test("CA-15: la linea di «adesso» e «Liberi insieme» nel giorno di oggi", () => {
    const wednesday = week().days[2]!;
    const kinds = wednesday.items.map((item) =>
      item.kind === "event"
        ? item.title
        : item.kind === "adesso"
          ? `adesso ${item.time}`
          : item.kind === "insieme"
            ? `insieme ${item.time}`
            : "contorno",
    );
    expect(kinds).toEqual([
      "Scuola",
      "Riunione di progetto",
      "Pranzo con Chiara",
      "Laura ha un impegno",
      "adesso 15:52",
      "Nuoto Sofia",
      "insieme 18:30",
    ]);
    // Only for the filter that has an adult; never for the other days past.
    const sofia = week(["sofia"]).days[2]!.items.map((item) => item.kind);
    expect(sofia).not.toContain("insieme");
    expect(week().days[0]!.items.map((item) => item.kind)).not.toContain(
      "insieme",
    );
  });

  test("CA-17: «Alla stessa ora» per le righe sovrapposte della stessa persona", () => {
    const thursday = week().days[3]!;
    const groups = thursday.items.filter((item) => item.kind === "sovrapposti");
    expect(groups).toHaveLength(1);
    expect(
      groups[0]?.kind === "sovrapposti" && groups[0].rows.map((r) => r.title),
    ).toEqual(["Commercialista", "Calcio Tommaso"]);
    const outside = thursday.items.filter((item) => item.kind === "event");
    expect(outside.map((item) => (item as EventRow).title)).toEqual([
      "Danza Sofia",
    ]);
    // With only Laura the rows are not overlapped for a person that is shown.
    expect(
      week(["laura"]).days.flatMap((day) =>
        day.items.filter((item) => item.kind === "sovrapposti"),
      ),
    ).toHaveLength(0);
  });

  test("§4: il contorno sta al posto della sua prima riga, anche a catena", () => {
    const rows = [
      full("a", 10, "09:00", "10:00", "Prima", ["marco"]),
      full("x", 10, "09:15", "09:45", "In mezzo", ["biscotto"]),
      full("b", 10, "09:30", "11:00", "Seconda", ["marco"]),
      full("c", 10, "10:30", "12:00", "Terza", ["marco"]),
    ];
    const overlaps = rows
      .filter((row) => row.id !== "x")
      .map((row) => ({
        memberId: "marco",
        day: "2027-06-10",
        eventId: row.id,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        masked: false,
      }));
    const model = buildWeek({
      weekKey: WEEK,
      events: keyEvents(rows),
      overlaps,
      members: people,
      meId: "marco",
      chosen: [],
      todayKey: TODAY,
      nowMs: NOW,
    });
    const shape = model.days[3]!.items.flatMap((item) =>
      item.kind === "sovrapposti"
        ? [`[${item.rows.map((row) => row.title).join(", ")}]`]
        : item.kind === "event"
          ? [item.title]
          : [],
    );
    expect(shape).toEqual(["[Prima, Seconda, Terza]", "In mezzo"]);
  });

  /**
   * Thursday of a week where the database flags every row for its people, so
   * that only the rule of the contour decides what goes in it.
   */
  function flaggedThursday(rows: (FullEvent | MaskedEvent)[]): string[] {
    const overlaps: EventOverlap[] = rows.flatMap((row) =>
      (row.masked ? [row.authorMemberId ?? ""] : row.memberIds).map(
        (memberId) => ({
          memberId,
          day: "2027-06-10",
          eventId: row.masked ? null : row.id,
          startsAt: row.startsAt,
          endsAt: row.endsAt,
          masked: row.masked,
        }),
      ),
    );
    const model = buildWeek({
      weekKey: WEEK,
      events: keyEvents(rows),
      overlaps,
      members: people,
      meId: "marco",
      chosen: [],
      todayKey: TODAY,
      nowMs: NOW,
    });
    return model.days[3]!.items.flatMap((item) =>
      item.kind === "sovrapposti"
        ? [`[${item.rows.map((row) => row.title).join(", ")}]`]
        : item.kind === "event"
          ? [item.title]
          : [],
    );
  }

  test("§4 R1: due impegni della stessa persona che si toccano soltanto restano senza contorno", () => {
    expect(
      flaggedThursday([
        full("a", 10, "09:00", "10:00", "Prima", ["marco"]),
        full("b", 10, "10:00", "11:00", "Dopo", ["marco"]),
      ]),
    ).toEqual(["Prima", "Dopo"]);
  });

  test("§4 R1: una riga mascherata sta nel contorno con un impegno del suo autore", () => {
    const rows = [
      full("a", 10, "09:00", "10:00", "Spesa", ["laura"]),
      masked(10, "09:30", "10:30", "laura"),
    ];
    expect(flaggedThursday(rows)).toEqual(["[Spesa, Laura ha un impegno]"]);
    // The masked row of another author does not join.
    expect(
      flaggedThursday([rows[0]!, masked(10, "09:30", "10:30", "marco")]),
    ).toEqual(["Spesa", "Marco ha un impegno"]);
  });

  // #1194: the contour counts the people of `list_event_overlaps`, never the
  // author of an event without people.

  /** What the database flags: the rows of one person whose times cross. */
  function databaseOverlaps(rows: FullEvent[]): EventOverlap[] {
    const peopleOf = (row: FullEvent) =>
      new Set(
        [...row.memberIds, row.escortMemberId, row.pickupMemberId].filter(
          (id): id is string => Boolean(id),
        ),
      );
    return rows.flatMap((row) =>
      [...peopleOf(row)]
        .filter((memberId) =>
          rows.some(
            (other) =>
              other !== row &&
              peopleOf(other).has(memberId) &&
              other.startsAt < row.endsAt &&
              row.startsAt < other.endsAt,
          ),
        )
        .map((memberId) => ({
          memberId,
          day: "2027-06-10",
          eventId: row.id,
          startsAt: row.startsAt,
          endsAt: row.endsAt,
          masked: false,
        })),
    );
  }

  /** The example of #1194, with the trip of the bike as given. */
  function bikeThursday(
    trip: Partial<FullEvent>,
    chosen: string[] = [],
  ): string[] {
    const rows = [
      full("a", 10, "17:00", "18:00", "Riunione", ["marco"]),
      full("b", 10, "17:10", "17:50", "Ritiro della bici", [], trip),
      full("c", 10, "17:20", "18:00", "Yoga", ["laura"]),
      full("d", 10, "17:30", "18:30", "Chiamata col dentista", ["marco"]),
    ];
    const model = buildWeek({
      weekKey: WEEK,
      events: keyEvents(rows),
      overlaps: databaseOverlaps(rows),
      members: people,
      meId: "marco",
      chosen,
      todayKey: TODAY,
      nowMs: NOW,
    });
    return model.days[3]!.items.flatMap((item) =>
      item.kind === "sovrapposti"
        ? [`[${item.rows.map((row) => row.title).join(", ")}]`]
        : item.kind === "event"
          ? [item.title]
          : [],
    );
  }

  const MARCO_GROUP = "[Riunione, Chiamata col dentista]";
  const LAURA_GROUP = "[Ritiro della bici, Yoga]";

  for (const [ca, trip] of [
    ["CA-1", { escortMemberId: "laura" }],
    ["CA-5", { pickupMemberId: "laura" }],
  ] as const) {
    test(`#1194 ${ca}: senza persone conta chi porta o riprende, non l'autore`, () => {
      expect(bikeThursday(trip)).toEqual([MARCO_GROUP, LAURA_GROUP]);
    });

    test(`#1194 ${ca} con CA-3, CA-4: il filtro di una persona`, () => {
      // Marco: the bike stays in the list (he wrote it), outside the contour.
      expect(bikeThursday(trip, ["marco"])).toEqual([
        MARCO_GROUP,
        "Ritiro della bici",
      ]);
      expect(bikeThursday(trip, ["laura"])).toEqual([LAURA_GROUP]);
    });

    test(`#1194 ${ca} con CA-7: con due persone nel filtro restano due contorni`, () => {
      expect(bikeThursday(trip, ["marco", "laura"])).toEqual([
        MARCO_GROUP,
        LAURA_GROUP,
      ]);
    });
  }

  test("#1194 CA-6: senza persone e senza chi porta non entra in nessun contorno", () => {
    expect(bikeThursday({})).toEqual([
      MARCO_GROUP,
      "Ritiro della bici",
      "Yoga",
    ]);
  });

  test("§7: la disposizione si sceglie in una sola funzione", () => {
    // Computer (A4c #671): the lens decides, whatever the choice.
    expect(weekArrangement({ wide: true, lens: "io", choice: "corsie" })).toBe(
      "ore",
    );
    expect(
      weekArrangement({ wide: true, lens: "nest", choice: "elenco" }),
    ).toBe("corsie");
    expect(
      weekArrangement({ wide: false, lens: "nest", choice: "elenco" }),
    ).toBe("elenco");
  });
});

test.describe("corsie", () => {
  const model = week();
  const lanes = buildLanes({
    weekKey: WEEK,
    events: EVENTS,
    members: people,
    chosen: [],
    evenings: model.evenings,
    showTogether: model.togetherShown,
  });
  const cell = (name: string, dayIndex: number) => {
    const lane = lanes.find(
      (l) => (l.kind === "person" ? l.person.name : "Liberi insieme") === name,
    );
    return lane?.cells[dayIndex]?.text;
  };

  test("CA-18, CA-19: sette righe e le celle a parole", () => {
    expect(lanes).toHaveLength(7);
    expect(cell("Marco", 2)).toBe("mattina, pomeriggio");
    expect(cell("Laura", 4)).toBe("pomeriggio");
    expect(cell("Laura", 5)).toBe("libero");
    expect(cell("Marco", 6)).toBe("libero");
    expect(cell("Biscotto", 5)).toBe("mattina");
    expect(cell("Liberi insieme", 2)).toBe("la sera");
  });

  test("CA-20: le righe seguono il filtro", () => {
    const some = buildLanes({
      weekKey: WEEK,
      events: EVENTS,
      members: people,
      chosen: ["marco", "laura"],
      evenings: model.evenings,
      showTogether: true,
    });
    expect(
      some.map((l) => (l.kind === "person" ? l.person.name : "Liberi insieme")),
    ).toEqual(["Marco", "Laura", "Liberi insieme"]);
    const onlySofia = buildLanes({
      weekKey: WEEK,
      events: EVENTS,
      members: people,
      chosen: ["sofia"],
      evenings: model.evenings,
      showTogether: false,
    });
    expect(onlySofia).toHaveLength(1);
  });

  test("CA-21: il giorno scelto è oggi, o il lunedì", () => {
    expect(defaultLaneDay(WEEK, TODAY)).toBe(TODAY);
    expect(defaultLaneDay("2027-06-14", TODAY)).toBe("2027-06-14");
  });
});

test.describe("la frase del viaggio (§2.4)", () => {
  const phrase = (
    trip: Partial<Parameters<typeof formatTripPhrase>[0]>,
  ): string =>
    formatTripPhrase({
      many: false,
      escort: null,
      pickup: null,
      escortDone: false,
      pickupDone: false,
      ...trip,
    });
  test("presente e passato, io e gli altri, uno e più persone", () => {
    expect(phrase({ escort: { kind: "member", name: "Laura" } })).toBe(
      "La porta Laura",
    );
    expect(
      phrase({ many: true, escort: { kind: "member", name: "Laura" } }),
    ).toBe("Li porta Laura");
    expect(phrase({ escort: { kind: "me" } })).toBe("La porti tu");
    expect(phrase({ escort: { kind: "me" }, escortDone: true })).toBe(
      "L'hai portata tu",
    );
    expect(
      phrase({
        many: true,
        escort: { kind: "member", name: "Laura" },
        escortDone: true,
      }),
    ).toBe("Li ha portati Laura");
    expect(
      phrase({
        escort: { kind: "member", name: "Laura" },
        escortDone: true,
        pickup: { kind: "me" },
      }),
    ).toBe("L'ha portata Laura, la riprendi tu");
    expect(
      phrase({ pickup: { kind: "member", name: "Marco" }, pickupDone: true }),
    ).toBe("L'ha ripresa Marco");
    expect(
      phrase({ many: true, pickup: { kind: "me" }, pickupDone: true }),
    ).toBe("Li hai ripresi tu");
  });
  test("da decidere, uno o tutti e due", () => {
    expect(phrase({ escort: { kind: "undecided" } })).toBe(
      "Chi la porta è da decidere",
    );
    expect(phrase({ many: true, pickup: { kind: "undecided" } })).toBe(
      "Chi li riprende è da decidere",
    );
    expect(
      phrase({ escort: { kind: "undecided" }, pickup: { kind: "undecided" } }),
    ).toBe("Andata e ritorno da decidere");
    expect(
      phrase({ escort: { kind: "undecided" }, pickup: { kind: "me" } }),
    ).toBe("Chi la porta è da decidere, la riprendi tu");
    expect(phrase({})).toBe("");
  });
});

test.describe("il messaggio", () => {
  const message = (
    options = DEFAULT_OPTIONS,
    weekKey = WEEK,
    events = EVENTS,
  ) =>
    buildMessage({
      nestName: "Casa Bianchi",
      weekKey,
      events,
      members,
      options,
    });

  test("CA-23: il testo di partenza, parola per parola", () => {
    expect(message().text).toBe(
      [
        "*La settimana di Casa Bianchi*",
        "7 – 13 giugno",
        "",
        "*Mer 9* · 08:10 scuola. Porta Laura · 17:00 nuoto Sofia. Porta Laura, riprende Marco",
        "*Gio 10* · 17:00 danza Sofia · 18:00 calcio Tommaso. Porta Marco",
        "",
        "*Da decidere*",
        "Chi porta Sofia giovedì (17:00 danza Sofia)",
      ].join("\n"),
    );
  });

  test("CA-25: senza «Chi porta e chi riprende» non ci sono i viaggi", () => {
    const text = message({ ...DEFAULT_OPTIONS, rides: false }).text;
    expect(text).not.toContain("Porta");
    expect(text).not.toContain("riprende");
    expect(text).toContain("17:00 danza Sofia");
    expect(text).toContain("*Da decidere*");
  });

  test("CA-26: con gli impegni di tutta la casa; mai privati, mascherati, luogo", () => {
    const text = message({ ...DEFAULT_OPTIONS, house: true }).text;
    for (const word of [
      "spesa grande",
      "riunione di progetto",
      "toelettatura Biscotto",
      "giornata al mare",
    ]) {
      expect(text).toContain(word);
    }
    const lower = text.toLowerCase();
    for (const word of ["colloquio di lavoro", "ha un impegno", "milano"]) {
      expect(lower).not.toContain(word);
    }
    expect(text).toContain("tutto il giorno");
  });

  test("CA-26: nemmeno il proprio impegno privato o «Occupato» entra", () => {
    const mine = keyEvents([
      full("p1", 8, "10:00", "11:00", "Visita privata", ["sofia"], {
        visibility: "private",
      }),
      full("p2", 8, "12:00", "13:00", "Occupato mio", ["sofia"], {
        visibility: "busy",
      }),
      full("p3", 8, "14:00", "15:00", "Scelto da pochi", ["sofia"], {
        visibility: "selected",
      }),
    ]);
    expect(message(DEFAULT_OPTIONS, WEEK, mine).isEmpty).toBe(true);
  });

  test("CA-27: una settimana senza impegni dice «Niente in programma.»", () => {
    expect(message(DEFAULT_OPTIONS, "2027-06-14").text).toBe(
      [
        "*La settimana di Casa Bianchi*",
        "14 – 20 giugno",
        "",
        "Niente in programma.",
      ].join("\n"),
    );
  });

  test("le righe per la pagina hanno il grassetto senza asterischi", () => {
    const lines = message().lines;
    expect(lines[0]).toEqual([
      { text: "La settimana di Casa Bianchi", bold: true },
    ]);
    expect(lines.flat().some((segment) => segment.text.includes("*"))).toBe(
      false,
    );
  });

  test("la prima lettera del titolo: minuscola, salvo il nome di una persona", () => {
    const names = members.map((member) => member.name);
    expect(lowerFirst("Nuoto Sofia", names)).toBe("nuoto Sofia");
    expect(lowerFirst("Sofia dal nonno", names)).toBe("Sofia dal nonno");
  });

  test("le scelte e le settimane del foglio", () => {
    expect(optionsSummary(DEFAULT_OPTIONS)).toBe(
      "Impegni dei figli, viaggi, da decidere",
    );
    expect(
      optionsSummary({
        kids: false,
        rides: false,
        undecided: false,
        house: false,
      }),
    ).toBe("Niente");
    expect(
      weekChoices({ startKey: WEEK, currentKey: WEEK }).map((c) => c.label),
    ).toEqual([
      "Questa settimana, 7 – 13 giugno",
      "La prossima, 14 – 20 giugno",
    ]);
    expect(
      weekChoices({ startKey: "2027-05-31", currentKey: WEEK }).map(
        (c) => c.label,
      ),
    ).toEqual([
      "31 maggio – 6 giugno",
      "Questa settimana, 7 – 13 giugno",
      "La prossima, 14 – 20 giugno",
    ]);
  });
});
