import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import { createEvent, type EventSpec } from "../fixtures/calendario";
import { open } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Giorno and Mese at 960 px (#537, a7bf8270): the computer shell starts at
// 900 px, the computer layout of the pages at 1024 px; in between the pages
// draw their phone layout inside the computer shell. One h1 visible, nothing
// under the sidebar, axe clean, light and dark. Week of 7–13 June 2021, clock
// at Wednesday 9 June, 15:52 in Rome. Runs in the desktop project only (the
// viewport is fixed here).

const NOW = new Date("2021-06-09T13:52:00Z");
const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
];
const EVENTS: { who: string; spec: EventSpec }[] = [
  {
    who: "Marco",
    spec: {
      title: "Scuola",
      day: "2021-06-09",
      from: "8:10",
      to: "12:30",
      participants: ["Sofia"],
      escort: "Laura",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Nuoto Sofia",
      day: "2021-06-09",
      from: "17:00",
      to: "18:30",
      participants: ["Sofia"],
      escort: "Laura",
    },
  },
];

const test = base.extend<object, { nest: CasaNest }>({
  nest: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
      try {
        for (const { who, spec } of EVENTS) await createEvent(nest, who, spec);
        await provide(nest);
      } finally {
        await cleanup();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],
});

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  viewport: { width: 960, height: 800 },
});

test.beforeEach(({}, testInfo) => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.skip(testInfo.project.name !== "desktop", "Larghezza fissa a 960 px");
  test.setTimeout(180_000);
});

const PAGES = [
  {
    name: "giorno",
    path: "/calendario/giorno?giorno=2021-06-09",
    h1: /Mercoledì 9/,
  },
  { name: "mese", path: "/calendario/mese?mese=2021-06", h1: /Giugno 2021/ },
] as const;

for (const scheme of ["light", "dark"] as const) {
  for (const p of PAGES) {
    test(`${p.name} a 960 px, ${scheme}: un h1, niente sotto la barra, axe`, async ({
      page,
      baseURL,
      nest,
    }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, baseURL, nest, {
        who: "Marco",
        path: p.path,
        now: NOW,
        pause: false,
      });
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

      // one h1, visible
      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toHaveCount(1);
      await expect(h1).toBeVisible();
      await expect(h1).toHaveText(p.h1);

      // nothing under the sidebar: the page content starts at its right edge
      await expectBesideSidebar(page);

      // axe
      const results = await new AxeBuilder({ page }).analyze();
      expect(
        results.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => ({
            id: v.id,
            nodes: v.nodes.map((n) => n.target.join(" ")),
          })),
      ).toEqual([]);
    });

    test(`${p.name} a 960 px, ${scheme}`, async ({ page, baseURL, nest }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, baseURL, nest, {
        who: "Marco",
        path: p.path,
        now: NOW,
      });
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(`${p.name}-960-${scheme}.png`);
    });
  }
}

async function expectBesideSidebar(page: Page) {
  const overlap = await page.evaluate(() => {
    const sideRight =
      [...document.querySelectorAll("aside, nav")]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.left <= 1 && r.height > 300)
        .map((r) => r.right)[0] ?? 0;
    const main = document.querySelector("main");
    if (!main) return ["no main"];
    const bad: string[] = [];
    for (const el of main.querySelectorAll("h1, button, a, [role=group]")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.left < sideRight - 1)
        bad.push(
          `${el.tagName} ${Math.round(r.left)} < ${Math.round(sideRight)}`,
        );
    }
    return bad;
  });
  expect(overlap).toEqual([]);
}
