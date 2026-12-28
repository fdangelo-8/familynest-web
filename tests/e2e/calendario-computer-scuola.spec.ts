import type { Page, Route } from "@playwright/test";
import { it } from "../../src/components/calendario-computer/messages/it";
import { buildNest, CORS, type CasaNest } from "../fixtures/casa";
import {
  createEvent,
  dayArea,
  dayPath,
  desktopOnly,
  expect,
  h1,
  main,
  openComputer,
  panel,
  pathOfPage,
  test,
  withNest,
} from "../fixtures/calendario-computer";
import { watchNetwork } from "../fixtures/calendario";
import {
  addCalendar,
  addClosure,
  addDayTime,
  addSchool,
  band,
  bands,
  column,
  expectBandHours,
  expectBandText,
  hourHeight,
  openSchoolDay,
  removeCalendar,
  removeClosure,
  SATURDAY,
  SCHOOL_MEMBERS,
  setRegion,
  THURSDAY,
  WEDNESDAY,
} from "../fixtures/scuola";

// #1104, point 1: the «Scuola» band behind the children's columns in the Day on
// the computer. Every test writes its own school data in its own Nest.

desktopOnly();

const EMPTY_TITLE = "Una giornata tutta libera";
const emptyBox = (page: Page) =>
  main(page).getByRole("heading", { name: EMPTY_TITLE });

/** Sofia and Tommaso at school Monday to Friday, 08:30–16:30. */
async function withSchool(run: (nest: CasaNest) => Promise<void>) {
  await withNest(SCHOOL_MEMBERS, async (nest) => {
    await addSchool(nest, "Sofia");
    await addSchool(nest, "Tommaso");
    await run(nest);
  });
}

test("CA-1: il 10 giugno la fascia sta solo nelle colonne di Sofia e Tommaso, dalle 8:30 alle 16:30", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    for (const child of ["Sofia", "Tommaso"]) {
      await expectBandText(page, child, "8:30–16:30");
      await expect(band(page, child)).toBeInViewport();
      await expectBandHours(page, child, 8.5, 16.5);
      // A background with stripes.
      await expect(band(page, child)).toHaveCSS(
        "background-image",
        /repeating-linear-gradient/,
      );
    }
    for (const other of ["Marco", "Laura", "Biscotto", "Miele"]) {
      await expect(column(page, other)).toHaveCount(1);
      await expect(band(page, other)).toHaveCount(0);
    }
  });
});

test("CA-2: il clic sulla fascia non fa nulla, non è link né pulsante, il lettore di schermo legge «Sofia, Scuola, 8:30–16:30» e gli impegni stanno sopra", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await createEvent(nest, "Marco", {
      title: "Dentista",
      day: THURSDAY,
      from: "10:00",
      to: "11:00",
      participants: ["Sofia"],
    });
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    const school = band(page, "Sofia");
    await expect(school).toHaveCount(1);
    const before = pathOfPage(page);

    // The only text outside `aria-hidden` is the one of the criterion.
    const read = await school.evaluate((el) => {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      return copy.textContent?.trim();
    });
    expect(read).toBe("Sofia, Scuola, 8:30–16:30");
    await expect(dayArea(page)).toMatchAriaSnapshot(`
      - region "Le ore del giorno":
        - text: /Sofia, Scuola, 8:30–16:30/
    `);

    await expect(
      school.locator("a, button, [tabindex], [role=button], [role=link]"),
    ).toHaveCount(0);
    expect(
      await school.evaluate(
        (el) => !el.closest("a, button, [role=button], [role=link]"),
      ),
    ).toBe(true);
    expect(await school.getAttribute("tabindex")).toBeNull();
    expect(await school.getAttribute("role")).toBeNull();

    // A click in the band, away from the event.
    const h = await hourHeight(page);
    const box = (await school.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + h * 4);
    await expect(panel(page)).toHaveCount(0);
    expect(pathOfPage(page)).toBe(before);
    await expect(school).not.toBeFocused();

    // The event is above the band and keeps the whole column.
    const event = column(page, "Sofia").getByRole("link", { name: /Dentista/ });
    const eventBox = (await event.boundingBox())!;
    const onTop = await event.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(
        r.x + r.width / 2,
        r.y + r.height / 2,
      );
      return el === hit || el.contains(hit);
    });
    expect(onTop, "l'impegno sta sopra la fascia").toBe(true);
    const columnBox = (await column(page, "Sofia").boundingBox())!;
    expect(eventBox.width).toBeGreaterThan(columnBox.width * 0.8);
    await event.click();
    await expect(panel(page)).toBeVisible();
    await expect(panel(page)).not.toContainText("Scuola");
  });
});

test("CA-3: l'orario del giovedì di Sofia vale solo per lei", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await addDayTime(nest, "Sofia", 4, "08:30", "13:00");
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Sofia", "8:30–13:00");
    await expectBandText(page, "Tommaso", "8:30–16:30");
    await expectBandHours(page, "Sofia", 8.5, 13);
    // Another day of the week keeps the hours of the profile.
    await openSchoolDay(page, baseURL, nest, WEDNESDAY);
    await expectBandText(page, "Sofia", "8:30–16:30");
  });
});

test("CA-4: sabato 12 giugno non c'è nessuna fascia", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await openSchoolDay(page, baseURL, nest, SATURDAY);
    // The box waits for the school data: the absence is not a matter of time.
    await expect(emptyBox(page)).toBeVisible();
    await expect(bands(page)).toHaveCount(0);
  });
});

test("CA-5: con una chiusura «Tutto il giorno» per Sofia resta solo la fascia di Tommaso", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await addClosure(nest, {
      kind: "all_day",
      from: THURSDAY,
      children: ["Sofia"],
    });
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Tommaso", "8:30–16:30");
    await expect(band(page, "Sofia")).toHaveCount(0);
  });
});

test("CA-6: «Esce prima» cambia la fine, «Entra dopo» l'inizio, e se l'inizio non precede la fine non c'è fascia", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    const early = await addClosure(nest, {
      kind: "leaves_early",
      from: THURSDAY,
      children: ["Sofia"],
      at: "12:00",
    });
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Sofia", "8:30–12:00");
    await expectBandText(page, "Tommaso", "8:30–16:30");
    await expectBandHours(page, "Sofia", 8.5, 12);
    await removeClosure(nest, early);

    const late = await addClosure(nest, {
      kind: "enters_late",
      from: THURSDAY,
      children: ["Sofia"],
      at: "10:00",
    });
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Sofia", "10:00–16:30");
    await expectBandHours(page, "Sofia", 10, 16.5);
    await removeClosure(nest, late);

    await addClosure(nest, {
      kind: "enters_late",
      from: THURSDAY,
      children: ["Sofia"],
      at: "16:30",
    });
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Tommaso", "8:30–16:30");
    await expect(band(page, "Sofia")).toHaveCount(0);
  });
});

test("CA-7: un periodo senza lezioni, l'ultimo giorno il 9/6 o il primo non ancora arrivato tolgono la fascia a Sofia", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await setRegion(nest, "Sofia");

    // Positive control: a calendar in which 10 June is a day of lessons.
    let year = await addCalendar(nest);
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Sofia", "8:30–16:30");
    // Before the first day of lessons (14 September 2020).
    await openSchoolDay(page, baseURL, nest, "2020-09-10");
    await expectBandText(page, "Tommaso", "8:30–16:30");
    await expect(band(page, "Sofia")).toHaveCount(0);
    await removeCalendar(nest, year);

    year = await addCalendar(nest, {
      periods: [{ name: "Ponte di prova", from: THURSDAY, to: "2021-06-11" }],
    });
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Tommaso", "8:30–16:30");
    await expect(band(page, "Sofia")).toHaveCount(0);
    await removeCalendar(nest, year);

    await addCalendar(nest, { endsOn: WEDNESDAY });
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Tommaso", "8:30–16:30");
    await expect(band(page, "Sofia")).toHaveCount(0);
    // The last day of lessons is still a day of school.
    await openSchoolDay(page, baseURL, nest, WEDNESDAY);
    await expectBandText(page, "Sofia", "8:30–16:30");
  });
});

test("CA-8: senza calendario scolastico in luglio e agosto non c'è nessuna fascia, a giugno e settembre sì", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    for (const day of ["2021-07-15", "2021-08-12"]) {
      await openSchoolDay(page, baseURL, nest, day);
      await expect(emptyBox(page)).toBeVisible();
      await expect(bands(page)).toHaveCount(0);
    }
    for (const day of [THURSDAY, "2020-09-10"]) {
      await openSchoolDay(page, baseURL, nest, day);
      await expect(bands(page)).toHaveCount(2);
    }
  });
});

test("CA-9: con l'impegno «Scuola» c'è il blocco e nessuna fascia, qualunque sia la maiuscola", async ({
  page,
  baseURL,
}) => {
  const members = [
    ...SCHOOL_MEMBERS,
    // Control: a child at school with no event «Scuola».
    { name: "Anna", kind: "child" as const, color: "peonia" as const },
  ];
  await withNest(members, async (nest) => {
    for (const child of ["Sofia", "Tommaso", "Anna"]) {
      await addSchool(nest, child);
    }
    await createEvent(nest, "Marco", {
      title: "Scuola",
      day: WEDNESDAY,
      from: "8:10",
      to: "12:30",
      participants: ["Sofia", "Tommaso"],
      escort: "Laura",
    });
    await createEvent(nest, "Marco", {
      title: "SCUOLA",
      day: THURSDAY,
      from: "8:30",
      to: "16:30",
      participants: ["Sofia"],
    });

    await openSchoolDay(page, baseURL, nest, WEDNESDAY);
    await expectBandText(page, "Anna", "8:30–16:30");
    for (const child of ["Sofia", "Tommaso"]) {
      await expect(
        column(page, child).getByRole("link", { name: /Scuola/ }),
      ).toBeVisible();
      await expect(band(page, child)).toHaveCount(0);
    }

    // Only for the child of the event.
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Tommaso", "8:30–16:30");
    await expect(
      column(page, "Sofia").getByRole("link", { name: /SCUOLA/ }),
    ).toBeVisible();
    await expect(band(page, "Sofia")).toHaveCount(0);
  });
});

test("CA-10: un giorno di scuola senza impegni si apre dalle 8:00 e non dice «tutta libera», un sabato sì", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    const opensAt = async (hour: number) => {
      const h = await hourHeight(page);
      await expect
        .poll(async () =>
          Math.abs(
            (await dayArea(page).evaluate((el) => el.scrollTop)) - hour * h,
          ),
        )
        .toBeLessThanOrEqual(2);
    };
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expect(bands(page)).toHaveCount(2);
    await opensAt(8);
    await expect(emptyBox(page)).toHaveCount(0);

    await openSchoolDay(page, baseURL, nest, SATURDAY);
    await expect(emptyBox(page)).toBeVisible();
    await expect(bands(page)).toHaveCount(0);
    await opensAt(8);
  });
});

test("CA-10: la fascia conta per l'ora di apertura", async ({
  page,
  baseURL,
}) => {
  await withNest(SCHOOL_MEMBERS, async (nest) => {
    await addSchool(nest, "Sofia", { startsAt: "10:00" });
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expect(bands(page)).toHaveCount(1);
    const h = await hourHeight(page);
    await expect
      .poll(async () =>
        Math.abs((await dayArea(page).evaluate((el) => el.scrollTop)) - 10 * h),
      )
      .toBeLessThanOrEqual(2);
  });
});

for (const scrolled of [true, false]) {
  const title = scrolled
    ? "CA-10: se la scuola arriva dopo gli impegni, l'area già scorsa resta dove l'ha lasciata l'utente"
    : "CA-10: se la scuola arriva dopo gli impegni e nessuno ha scorso, l'area va all'ora della fascia";
  test(title, async ({ page, baseURL }) => {
    await withNest(SCHOOL_MEMBERS, async (nest) => {
      await addSchool(nest, "Sofia", { startsAt: "10:00" });
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        "**/rest/v1/rpc/list_school_days_off*",
        async (route: Route) => {
          if (route.request().method() === "OPTIONS") return route.continue();
          await gate;
          await route.continue().catch(() => {});
        },
      );
      // Events read, school still on the way: the area is open at 8:00.
      await openComputer(page, baseURL, nest, { path: dayPath(10) });
      const top = () => dayArea(page).evaluate((el) => el.scrollTop);
      const h = await hourHeight(page);
      await expect
        .poll(async () => Math.abs((await top()) - 8 * h))
        .toBeLessThanOrEqual(2);
      await expect(bands(page)).toHaveCount(0);

      let left = 0;
      if (scrolled) {
        await dayArea(page).evaluate((el, value) => {
          el.scrollTop = value;
        }, 3 * h);
        left = await top();
        expect(Math.abs(left - 3 * h)).toBeLessThanOrEqual(2);
      }

      release();
      // The area is placed in the same drawing as the band.
      await expect(bands(page)).toHaveCount(1);
      const wanted = scrolled ? left : 10 * h;
      await expect
        .poll(async () => Math.abs((await top()) - wanted))
        .toBeLessThanOrEqual(2);
    });
  });
}

for (const [what, pattern] of [
  ["list_school_days_off", "**/rest/v1/rpc/list_school_days_off*"],
  ["child_profiles", "**/rest/v1/child_profiles*"],
  ["child_school_day_times", "**/rest/v1/child_school_day_times*"],
] as const) {
  test(`CA-11: se ${what} risponde 500 ci sono gli impegni, nessuna fascia e nessuna pagina di errore`, async ({
    page,
    baseURL,
  }) => {
    await withSchool(async (nest) => {
      await createEvent(nest, "Marco", {
        title: "Danza Sofia",
        day: THURSDAY,
        from: "17:00",
        to: "18:00",
        participants: ["Sofia"],
      });
      let failed = 0;
      await page.route(pattern, async (route: Route) => {
        if (route.request().method() === "OPTIONS") {
          return route.fulfill({ status: 204, headers: CORS });
        }
        failed += 1;
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({ code: "XX000", message: "fake failure" }),
        });
      });
      await openSchoolDay(page, baseURL, nest, THURSDAY);
      expect(failed).toBeGreaterThan(0);
      await expect(
        column(page, "Sofia").getByRole("link", { name: /Danza Sofia/ }),
      ).toBeVisible();
      await expect(h1(page)).toHaveText("Giovedì 10");
      await expect(bands(page)).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Riprova" })).toHaveCount(
        0,
      );
      await expect(
        page.getByRole("alert").filter({ hasText: /\S/ }),
      ).toHaveCount(0);
    });
  });
}

test("CA-12: con la lente «Io» o a 899 × 844 (e a 390) non c'è nessuna fascia", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await createEvent(nest, "Marco", {
      title: "Commercialista",
      day: THURSDAY,
      from: "17:00",
      to: "18:00",
      participants: ["Marco", "Sofia"],
    });
    const event = () =>
      main(page).getByRole("link", { name: /Commercialista/ });
    const path = dayPath(10);

    await openComputer(page, baseURL, nest, { path, lens: "io" });
    await expect(event().first()).toBeVisible();
    await expect(bands(page)).toHaveCount(0);

    for (const size of [
      { width: 899, height: 844 },
      { width: 390, height: 844 },
    ]) {
      // The shape of the phone has no computer clock bar: resize and reload.
      await page.setViewportSize(size);
      await page.clock.resume();
      await page.goto(path);
      await expect(event().first()).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await expect(bands(page)).toHaveCount(0);
      await expect(main(page)).not.toContainText("8:30–16:30");
    }

    // Positive control: the same Nest, lens «Nest», on the computer.
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expect(bands(page)).toHaveCount(2);
  });
});

test("CA-12: con il filtro senza Tommaso resta solo la fascia di Sofia", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expect(bands(page)).toHaveCount(2);
    await page.getByTestId("chi-vedo").click();
    const menu = page.getByRole("menu", { name: "Chi vedo" });
    await menu.getByRole("menuitemcheckbox", { name: /Tommaso/ }).click();
    await page.keyboard.press("Escape");
    await expect(column(page, "Tommaso")).toHaveCount(0);
    await expect(bands(page)).toHaveCount(1);
    await expectBandText(page, "Sofia", "8:30–16:30");
  });
});

const SECRETS = {
  schoolName: "Istituto Zanzibar",
  schoolClass: "3Z riservata",
  note: "nota riservata mensa",
  reason: "Motivo riservato seggio",
  period: "Periodo riservato ponte",
};

/** Nest A with every school text that must not reach a page, and times of its own. */
async function withSecrets(run: (nest: CasaNest) => Promise<void>) {
  await withNest(SCHOOL_MEMBERS, async (nest) => {
    for (const child of ["Sofia", "Tommaso"]) {
      await addSchool(nest, child, {
        startsAt: "07:45",
        endsAt: "13:45",
        schoolName: SECRETS.schoolName,
        schoolClass: SECRETS.schoolClass,
        note: SECRETS.note,
      });
    }
    await setRegion(nest, "Sofia");
    await addCalendar(nest, {
      periods: [{ name: SECRETS.period, from: "2021-06-21", to: "2021-06-22" }],
    });
    await addClosure(nest, {
      kind: "leaves_early",
      from: THURSDAY,
      children: ["Tommaso"],
      at: "12:15",
      reason: SECRETS.reason,
    });
    await run(nest);
  });
}

/** Bodies of the three school readings, with the columns asked for. */
function watchSchool(page: Page) {
  const seen: { path: string; select: string; body: Promise<string> }[] = [];
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (response.request().method() === "OPTIONS") return;
    if (
      !/child_profiles|child_school_day_times|list_school_days_off/.test(
        url.pathname,
      )
    )
      return;
    seen.push({
      path: url.pathname.split("/").pop()!,
      select: url.searchParams.get("select") ?? "",
      body: response.text().catch(() => ""),
    });
  });
  return seen;
}

test("CA-13: a Marco le risposte non portano nome, classe, nota della scuola né il motivo delle chiusure", async ({
  page,
  baseURL,
}) => {
  await withSecrets(async (nest) => {
    const net = watchNetwork(page);
    const reads = watchSchool(page);
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expectBandText(page, "Sofia", "7:45–13:45");
    await expectBandText(page, "Tommaso", "7:45–12:15");

    const all = (await net.bodies()) + (await page.content());
    // Positive control: the school readings are among what was collected.
    expect(all).toContain("07:45");
    for (const secret of Object.values(SECRETS)) {
      expect(all, `rete o DOM: ${secret}`).not.toContain(secret);
    }
    const allowed: Record<string, string[]> = {
      child_profiles: [
        "member_id",
        "school_starts_at",
        "school_ends_at",
        "school_days",
      ],
      child_school_day_times: ["member_id", "weekday", "starts_at", "ends_at"],
      list_school_days_off: [
        "source",
        "starts_on",
        "ends_on",
        "member_ids",
        "closure_kind",
        "at_time",
      ],
    };
    expect([...new Set(reads.map((r) => r.path))].sort()).toEqual(
      Object.keys(allowed).sort(),
    );
    for (const read of reads) {
      const rows = JSON.parse((await read.body) || "[]") as object[];
      for (const key of rows.flatMap((row) => Object.keys(row))) {
        expect(allowed[read.path], `${read.path}: ${key}`).toContain(key);
      }
    }
  });
});

test("CA-13: Paolo del Nest B non vede fasce né dati di scuola del Nest A, nemmeno in rete", async ({
  page,
  baseURL,
}) => {
  await withSecrets(async (nestA) => {
    const { nest: nestB, cleanup } = await buildNest("Casa Verdi", [
      { name: "Paolo", kind: "adult", color: "pomodoro", account: true },
      { name: "Leo", kind: "child", color: "salvia" },
    ]);
    try {
      // Leo has a school of his own: the positive control.
      await addSchool(nestB, "Leo", { startsAt: "09:00", endsAt: "15:00" });

      // Direct readings with Paolo's session: RLS gives him only his Nest.
      const paolo = nestB.users.Paolo!.client;
      const profiles = await paolo.from("child_profiles").select("member_id");
      expect(profiles.data).toEqual([{ member_id: nestB.members.Leo }]);
      const times = await paolo.from("child_school_day_times").select("*");
      expect(times.data).toEqual([]);
      const off = await paolo.rpc("list_school_days_off", {
        p_from: "2020-09-01",
        p_to: "2021-08-31",
      });
      expect(off.error).toBeNull();
      expect(off.data).toEqual([]);

      const net = watchNetwork(page);
      await openSchoolDay(page, baseURL, nestB, THURSDAY, { who: "Paolo" });
      await expectBandText(page, "Leo", "9:00–15:00");
      await expect(bands(page)).toHaveCount(1);

      const all = (await net.bodies()) + (await page.content());
      expect(all).toContain(nestB.members.Leo!);
      for (const forbidden of [
        ...Object.values(SECRETS),
        ...Object.values(nestA.members),
        nestA.householdId,
        "Sofia",
        "Tommaso",
        "07:45",
        "13:45",
        "12:15",
      ]) {
        expect(all, `Paolo: ${forbidden}`).not.toContain(forbidden);
      }
    } finally {
      await cleanup();
    }
  });
});

test("CA-14: i testi della fascia sono quelli di messages/it.ts", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await openSchoolDay(page, baseURL, nest, THURSDAY);
    await expect(
      band(page, "Sofia").locator('[aria-hidden="true"] > span').last(),
    ).toHaveText(it.school);
    await expect(
      band(page, "Sofia").getByText(
        it.schoolName
          .replace("{name}", "Sofia")
          .replace("{time}", "8:30–16:30"),
      ),
    ).toHaveCount(1);
  });
});
