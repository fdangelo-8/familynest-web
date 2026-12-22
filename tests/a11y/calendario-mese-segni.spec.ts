import {
  expect,
  test as base,
  type Locator,
  type Page,
} from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import { createEvent } from "../fixtures/calendario";
import { waitHydrated } from "../fixtures/esplora";
import { open } from "../fixtures/giorno";
import { cells, grid, selected } from "../fixtures/mese";
import {
  memberId,
  saveOccasion,
  userOf,
} from "../fixtures/notifiche-compleanni";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Mese (A6, #539, parte 1): what axe does not see. Touch areas of
// at least 44 px, one tab stop in the grid, order of the focus, ring of the
// focus on the number, and the contrast of the thin borders of the light
// signs (WCAG 1.4.11, decision #970), in the light and dark themes. The
// reading of the page with axe is in calendario-mese.spec.ts. Week of June
// 2021 like the other calendar specs, «adesso» is Wednesday 9 June, 15:52.

const NOW = new Date("2021-06-09T13:52:00Z");
const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
];

const test = base.extend<object, { june: CasaNest }>({
  june: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
      try {
        await createEvent(nest, "Marco", {
          title: "Commercialista",
          day: day(10),
          from: "17:00",
          to: "18:30",
          participants: ["Marco"],
        });
        await createEvent(nest, "Marco", {
          title: "Calcio Tommaso",
          day: day(10),
          from: "18:00",
          to: "19:00",
          participants: ["Tommaso"],
        });
        await saveOccasion(nest, "Marco", {
          kind: "birthday",
          title: "nonna Anna",
          on: day(12),
        });
        const { error } = await userOf(nest, "Marco").client.rpc(
          "save_school_closure",
          {
            p_member_ids: [memberId(nest, "Tommaso")],
            p_starts_on: day(14),
            p_ends_on: day(15),
            p_kind: "all_day",
            p_reason: "Chiusura di prova",
          },
        );
        if (error) throw new Error("Chiusura di prova non salvata");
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
  test.setTimeout(90_000);
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

async function openMonth(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
) {
  await open(page, baseURL, nest, {
    who: "Marco",
    path: "/calendario/mese?mese=2021-06",
    now: NOW,
    pause: false,
  });
  await waitHydrated(page.getByRole("group", { name: "Chi vedi" }));
}

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;

async function expectTouchArea(locator: Locator, what: string) {
  // The touch area is the element plus its transparent ::before (design
  // system): a box of 44 x 44 around the centre must hit the element. The
  // probes sit at 21 px, strictly inside the 44 px box: neighbouring areas
  // that touch exactly (36 px dots + 8 px gap) land on half pixels, so a probe
  // on the very edge (21.5 px) can legitimately hit the neighbour.
  for (const item of await locator.all()) {
    await item.scrollIntoViewIfNeeded();
    const misses = await item.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const points: [number, number][] = [
        [cx - 21, cy],
        [cx + 21, cy],
        [cx, cy - 21],
        [cx, cy + 21],
      ];
      return points.filter(([x, y]) => {
        const hit = document.elementFromPoint(x, y);
        return !hit || !element.contains(hit);
      }).length;
    });
    expect(misses, `${what}: area di tocco sotto i 44 px`).toBe(0);
  }
}

test("aree di tocco: giorni, frecce, filtro e selettore sono almeno 44 px", async ({
  page,
  baseURL,
  june,
}) => {
  await openMonth(page, baseURL, june);
  test.skip(!isPhone(page), "Le aree di tocco si controllano sul telefono");
  await expectTouchArea(cells(page), "giorno");
  await expectTouchArea(
    page.getByRole("button", { name: /^Mese (precedente|successivo)$/ }),
    "freccia",
  );
  const filter = page.getByRole("group", { name: "Chi vedi" });
  await expectTouchArea(filter.getByRole("button"), "filtro");
  await expectTouchArea(
    page
      .getByRole("group", { name: "Vista del calendario" })
      .getByRole("button"),
    "selettore della vista",
  );
});

test("tastiera: una sola sosta nella griglia, dopo il filtro e le frecce", async ({
  page,
  baseURL,
  june,
}) => {
  await openMonth(page, baseURL, june);
  // Exactly one cell is reachable with Tab: the chosen day.
  await expect(selected(page)).toHaveCount(1);
  const stops = await cells(page).evaluateAll(
    (buttons) => buttons.filter((button) => button.tabIndex === 0).length,
  );
  expect(stops).toBe(1);

  // Order: arrows, filter, then the chosen day, with no trap on the way.
  await page.getByRole("button", { name: "Mese successivo" }).focus();
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return "";
      if (el.closest(".griglia-mese")) return "griglia";
      return el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "";
    });
    seen.push(label);
    if (label === "griglia") break;
  }
  expect(seen.at(-1)).toBe("griglia");
  const gridIndex = seen.indexOf("griglia");
  expect(gridIndex).toBeGreaterThan(0);
  // After the grid, the next stop is out of the grid.
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(
      () => !!document.activeElement?.closest(".griglia-mese"),
    ),
  ).toBe(false);
});

for (const scheme of ["light", "dark"] as const) {
  test(`fuoco sul numero e contorni dei segni chiari, tema ${scheme}`, async ({
    page,
    baseURL,
    june,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await openMonth(page, baseURL, june);

    // Focus ring: on the disc of the number, not on the cell (spec §7).
    await selected(page).focus();
    await page.keyboard.press("ArrowRight");
    const ring = await page.evaluate(() => {
      const cell = document.activeElement as HTMLElement;
      const disc = cell.querySelector(
        ".griglia-mese__numero",
      ) as HTMLElement | null;
      if (!disc) return null;
      const style = getComputedStyle(disc);
      return {
        cellOutline: getComputedStyle(cell).outlineStyle,
        width: parseFloat(style.outlineWidth),
        style: style.outlineStyle,
      };
    });
    expect(ring).not.toBeNull();
    expect(ring?.cellOutline).toBe("none");
    expect(ring?.style).toBe("solid");
    expect(ring?.width ?? 0).toBeGreaterThanOrEqual(2);

    // Thin borders (WCAG 1.4.11): 3:1 against the page for the dots and the
    // grey square, and for the yellow disc.
    const ratios = await page.evaluate(() => {
      const parse = (value: string) =>
        (value.match(/rgba?\(([^)]+)\)/)?.[1] ?? "")
          .split(",")
          .slice(0, 3)
          .map((part) => Number(part.trim()));
      const lum = (rgb: number[]) => {
        const [r, g, b] = rgb.map((channel) => {
          const c = channel / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const ratio = (a: number[], b: number[]) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
        return (hi! + 0.05) / (lo! + 0.05);
      };
      const page = parse(getComputedStyle(document.body).backgroundColor);
      const edge = (el: Element | null) => {
        if (!el) return null;
        const shadow = getComputedStyle(el).boxShadow;
        if (!shadow.includes("inset")) return { inset: false, ratio: 0 };
        return { inset: true, ratio: ratio(parse(shadow), page) };
      };
      const first = (selector: string) => document.querySelector(selector);
      return {
        dot: edge(first(".griglia-mese__punto")),
        square: edge(
          first(".griglia-mese__cella--scuola .griglia-mese__numero"),
        ),
        legendSquare: edge(first(".legenda-mese__segno--scuola")),
      };
    });
    for (const [name, found] of Object.entries(ratios)) {
      expect(found, `${name} presente`).not.toBeNull();
      expect(found?.inset, `${name}: bordino interno`).toBe(true);
      expect(found?.ratio ?? 0, `${name}: contrasto`).toBeGreaterThanOrEqual(3);
    }
  });
}

test("il giorno scelto resta in primo piano dopo Invio, il fuoco non si sposta", async ({
  page,
  baseURL,
  june,
}) => {
  await openMonth(page, baseURL, june);
  await selected(page).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(selected(page)).toBeFocused();
  await expect(grid(page).locator('button[aria-pressed="true"]')).toHaveCount(
    1,
  );
});
