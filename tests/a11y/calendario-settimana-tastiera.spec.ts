import { expect, test as base, type Page } from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import { createEvent, type EventSpec } from "../fixtures/calendario";
import { waitHydrated } from "../fixtures/esplora";
import { open } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Settimana 2.0 (#537), visual tester checks beside axe: keyboard
// order and visible focus, touch areas of 44 px on the phone, and contrast of
// the lanes and of «Liberi insieme» in light and dark. Same data as
// tests/a11y/calendario-settimana.spec.ts (week 7–13 June 2021, clock at
// Wednesday 9 June, 15:52 in Rome).

const WEEK = "2021-06-07";
const NOW = new Date("2021-06-09T13:52:00Z");
const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
];

const EVENTS: { who: string; spec: EventSpec }[] = [
  {
    who: "Marco",
    spec: {
      title: "Scuola",
      day: day(9),
      from: "8:10",
      to: "12:30",
      participants: ["Sofia", "Tommaso"],
      escort: "Laura",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Nuoto Sofia",
      day: day(9),
      from: "17:00",
      to: "18:30",
      participants: ["Sofia"],
      escort: "Laura",
      pickup: "Marco",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Spesa grande",
      day: day(7),
      from: "10:00",
      to: "11:00",
      participants: ["Marco"],
    },
  },
];

const test = base.extend<object, { week: CasaNest }>({
  week: [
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

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(180_000);
});

// These checks are of the page of the phone shape: on the desktop project the
// window is too low for the computer views of A4c (#671, CA-3).
test.beforeEach(async ({ page }, info) => {
  if (info.project.name === "desktop") {
    await page.setViewportSize({ width: 1280, height: 599 });
  }
});

const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });

async function openWeek(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  scheme: "light" | "dark" = "light",
) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await open(page, baseURL, nest, {
    who: "Marco",
    path: `/calendario?settimana=${WEEK}`,
    now: NOW,
    pause: false,
  });
  await waitHydrated(filter(page));
}

/** Accessible name of the focused element, with the focus ring measured. */
async function focusState(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const cs = getComputedStyle(el);
    const outline =
      cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
    const shadow = cs.boxShadow !== "none";
    const name = el.getAttribute("aria-label") ?? (el.textContent ?? "").trim();
    return {
      name: name.replace(/\s+/g, " ").slice(0, 60),
      ring: outline || shadow,
    };
  });
}

test("tastiera: ordine del fuoco, anello visibile, nessuna trappola", async ({
  page,
  baseURL,
  week,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "mobile",
    "L'ordine della specifica è quello della forma del telefono; da 900 px decide A4c (#671)",
  );
  await openWeek(page, baseURL, week);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  const stops: { name: string; ring: boolean }[] = [];
  for (let i = 0; i < 45; i++) {
    await page.keyboard.press("Tab");
    const state = await focusState(page);
    if (state) stops.push({ name: state.name, ring: state.ring });
  }
  const names = stops.map((s) => s.name);
  // Order of the specification (§7): selector, arrows, +, «Tutti» and the
  // dots, «Vedi a corsie», «Manda la settimana», the days and rows.
  const expected = [
    "Giorno",
    "Settimana",
    "Mese",
    "Settimana precedente",
    "Settimana successiva",
    "Nuovo impegno",
    "Tutti",
    "Marco",
    "Vedi a corsie",
    "Manda la settimana",
  ];
  let from = 0;
  for (const name of expected) {
    const found = names.findIndex(
      (n, idx) => idx >= from && n.startsWith(name),
    );
    expect(
      found,
      `«${name}» non trovato in ordine: ${names.join(" | ")}`,
    ).toBeGreaterThanOrEqual(0);
    from = found + 1;
  }
  // every stop shows a ring
  expect(stops.filter((s) => !s.ring).map((s) => s.name)).toEqual([]);
  // no trap: the focus reaches the navigation of the app
  expect(names.some((n) => /^(Oggi|Casa|Spazi)/.test(n))).toBe(true);
});

test("tocco: aree di almeno 44 px sul telefono", async ({
  page,
  baseURL,
  week,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Aree di tocco: solo telefono");
  await openWeek(page, baseURL, week);
  const targets = [
    page.getByRole("button", { name: "Settimana precedente" }),
    page.getByRole("button", { name: "Settimana successiva" }),
    page.getByRole("link", { name: "Nuovo impegno" }),
    filter(page).getByRole("button", { name: "Tutti" }),
    filter(page).getByRole("button", { name: "Marco", exact: true }),
    filter(page).getByRole("button", { name: "Biscotto", exact: true }),
    page.getByRole("button", { name: "Vedi a corsie" }),
    page.getByRole("link", { name: "Manda la settimana" }),
    page.getByRole("link", { name: /Nuoto Sofia/ }),
  ];
  const small: string[] = [];
  for (const target of targets) {
    await target.scrollIntoViewIfNeeded();
    const box = await target.evaluate((el) => {
      const r = el.getBoundingClientRect();
      // the touch area: the box, or the 44 px area around its centre when the
      // hit test of those points still lands on the element (::before area)
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const hits = (dx: number, dy: number) => {
        const hit = document.elementFromPoint(cx + dx, cy + dy);
        return !!hit && el.contains(hit);
      };
      const w = r.width >= 44 || (hits(-21, 0) && hits(21, 0)) ? 44 : r.width;
      const h = r.height >= 44 || (hits(0, -21) && hits(0, 21)) ? 44 : r.height;
      return { w, h, name: el.getAttribute("aria-label") ?? el.textContent };
    });
    if (box.w < 44 || box.h < 44)
      small.push(`${(box.name ?? "").trim()} ${box.w}x${box.h}`);
  }
  expect(small).toEqual([]);

  await page.getByRole("button", { name: "Vedi a corsie" }).click();
  const dayButtons = page.locator(".corsie__giorno-pulsante");
  await expect(dayButtons).toHaveCount(7);
  const heights = await dayButtons.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
  // the whole column, at least 44 high (specification §7); the width is one
  // of seven columns of the grid (about 39 px at 390), so only the height counts
  expect(heights.filter((b) => b.h < 44)).toEqual([]);
  expect(heights.filter((b) => b.w < 36)).toEqual([]);
});

for (const scheme of ["light", "dark"] as const) {
  test(`contrasto: corsie e «Liberi insieme», tema ${scheme}`, async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week, scheme);
    await expect(page.getByText("Liberi insieme").first()).toBeVisible();
    const together = await page.evaluate(() => {
      const parse = (value: string): [number, number, number, number] => {
        const probe = document.createElement("canvas").getContext("2d")!;
        probe.fillStyle = "#000";
        probe.fillStyle = value;
        const c = probe.fillStyle;
        const hex = /^#([0-9a-f]{6})$/i.exec(c);
        if (hex) {
          const n = parseInt(hex[1]!, 16);
          return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
        }
        const m = /rgba?\(([^)]+)\)/.exec(c)!;
        const p = m[1]!.split(",").map((x) => parseFloat(x));
        return [p[0]!, p[1]!, p[2]!, p[3] ?? 1];
      };
      const lum = ([r, g, b]: number[]) => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
      };
      const ratio = (a: number[], b: number[]) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
        return (x! + 0.05) / (y! + 0.05);
      };
      const bgOf = (el: Element | null): number[] => {
        let node: Element | null = el;
        while (node) {
          const c = parse(getComputedStyle(node).backgroundColor);
          if (c[3]! > 0.99) return c;
          node = node.parentElement;
        }
        return [255, 255, 255, 1];
      };
      const rows = [...document.querySelectorAll(".riga-impegno--insieme")];
      const row = rows[0]!;
      const title = row.querySelector(".riga-impegno__titolo")!;
      const second = row.querySelector(".riga-impegno__seconda");
      const bg = bgOf(row);
      const out: Record<string, number> = {
        titolo: ratio(parse(getComputedStyle(title).color), bg),
      };
      if (second)
        out.seconda = ratio(parse(getComputedStyle(second).color), bg);
      return out;
    });
    for (const [what, value] of Object.entries(together)) {
      expect(value, `Liberi insieme, ${what}`).toBeGreaterThanOrEqual(4.5);
    }

    await page.getByRole("button", { name: "Vedi a corsie" }).click();
    await expect(page.locator(".corsie__barra.is-piena").first()).toBeVisible();
    const lanes = await page.evaluate(() => {
      const parse = (value: string) => {
        const probe = document.createElement("canvas").getContext("2d")!;
        probe.fillStyle = "#000";
        probe.fillStyle = value;
        const c = probe.fillStyle;
        const hex = /^#([0-9a-f]{6})$/i.exec(c);
        if (hex) {
          const n = parseInt(hex[1]!, 16);
          return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        }
        const m = /rgba?\(([^)]+)\)/.exec(c)!;
        return m[1]!.split(",").map((x) => parseFloat(x));
      };
      const lum = (rgb: number[]) => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(rgb[0]!) + 0.7152 * f(rgb[1]!) + 0.0722 * f(rgb[2]!);
      };
      const ratio = (a: number[], b: number[]) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
        return (x! + 0.05) / (y! + 0.05);
      };
      const page = parse(getComputedStyle(document.body).backgroundColor);
      const emptyBar = document.querySelector(".corsie__barra:not(.is-piena)");
      // The bars of the people sit on the empty bar of the lane (decision of
      // the designer, 30/11): the empty colour in the dark theme is a default
      // taken from the palette, not drawn.
      // (in the light theme the bars were measured on the page, as before)
      const base =
        emptyBar && lum(page) < 0.5
          ? parse(getComputedStyle(emptyBar).backgroundColor)
          : page;
      const result: { who: string; vsPage: number }[] = [];
      for (const bar of document.querySelectorAll(
        ".corsie__riga:not(.corsie__riga--insieme) .corsie__barra.is-piena",
      )) {
        const color = parse(getComputedStyle(bar).backgroundColor);
        const who = bar.closest("tr")?.querySelector("th")?.textContent ?? "?";
        result.push({ who: who.trim(), vsPage: ratio(color, base) });
      }
      const empty = document.querySelector(".corsie__barra:not(.is-piena)");
      const emptyVsPage = empty
        ? ratio(parse(getComputedStyle(empty).backgroundColor), page)
        : 1;
      return { result, emptyVsPage };
    });
    // a bar with a person is a graphic with meaning: 3:1 on the empty bar (1.4.11)
    expect(
      lanes.result.filter((l) => l.vsPage < 3),
      JSON.stringify(lanes.result),
    ).toEqual([]);
    // the empty bar stays quiet in both themes: a pale bar on the dark page
    // shouts louder than the full ones
    expect(lanes.emptyVsPage, "barra vuota sulla pagina").toBeLessThanOrEqual(
      3,
    );
  });
}
