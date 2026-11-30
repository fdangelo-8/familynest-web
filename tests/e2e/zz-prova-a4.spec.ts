import { expect, test } from "@playwright/test";
import { buildNest, type MemberSpec } from "../fixtures/casa";
import { createEvent } from "../fixtures/calendario";
import { open } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Prova temporanea di #537: da togliere prima della PR.
test.describe.configure({ retries: 0 });
test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
];

test("diagnosi: nido, impegni e pagina", async ({ page, baseURL }) => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(240_000);
  const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
  try {
    const errors: string[] = [];
    const specs: [string, Parameters<typeof createEvent>[2]][] = [
      [
        "Marco",
        { title: "Semplice", day: "2021-06-07", from: "10:00", to: "11:00" },
      ],
      [
        "Marco",
        {
          title: "Con viaggio",
          day: "2021-06-09",
          from: "17:00",
          to: "18:30",
          participants: ["Sofia"],
          escort: "Laura",
          pickup: "Marco",
        },
      ],
      [
        "Marco",
        {
          title: "Da decidere",
          day: "2021-06-10",
          from: "17:00",
          to: "18:00",
          participants: ["Sofia"],
          escortUndecided: true,
        },
      ],
      [
        "Laura",
        {
          title: "Occupata",
          day: "2021-06-09",
          from: "15:00",
          to: "16:00",
          participants: ["Laura"],
          visibility: "busy",
        },
      ],
      [
        "Marco",
        {
          title: "Tutto il giorno",
          day: "2021-06-13",
          endDay: "2021-06-14",
          from: "0:00",
          to: "0:00",
          allDay: true,
        },
      ],
    ];
    for (const [who, spec] of specs) {
      try {
        await createEvent(nest, who, spec);
      } catch (error) {
        errors.push(`${spec.title}: ${String(error)}`);
      }
    }
    console.log("ERRORI IMPEGNI", JSON.stringify(errors));
    await open(page, baseURL, nest, {
      who: "Marco",
      path: "/calendario?settimana=2021-06-07",
      now: new Date("2021-06-09T13:52:00Z"),
    });
    console.log("TESTO PAGINA", await page.getByRole("main").innerText());
    expect(errors).toEqual([]);
  } finally {
    await cleanup();
  }
});
