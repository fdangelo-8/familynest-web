import vm from "node:vm";
import { expect, test } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { dayMoment, splashDayKey } from "../../src/lib/datetime";
import {
  SPLASH_DURATION,
  SPLASH_DURATION_REDUCED,
  SPLASH_LAUNCH_KEY,
  SPLASH_PUBLIC_PATHS,
  SPLASH_STORAGE_KEY,
  decideSplash,
  splashBootstrapScript,
  type SplashInput,
} from "../../src/lib/splash";

// F6 (#507): the rule that decides the splash and `dayMoment`, without a
// browser. The script of the first frame is run in a sandbox, so what the page
// writes on <html> is checked against the same table.

const NOW = Date.parse("2026-11-18T14:00:00Z"); // 15:00 in Rome
const TODAY = "2026-11-18";

function input(overrides: Partial<SplashInput> = {}): SplashInput {
  return {
    installed: true,
    firstLoad: true,
    pathname: "/accesso",
    publicPaths: SPLASH_PUBLIC_PATHS,
    computerShape: false,
    state: {
      lastHiddenAt: new Date(NOW - 600_000).toISOString(),
      lastLongDay: TODAY,
      lastVersion: APP_VERSION,
    },
    nowMs: NOW,
    dayKey: TODAY,
    version: APP_VERSION,
    ...overrides,
  };
}

test.describe("decideSplash (tabella di §1)", () => {
  test("breve: stesso giorno, stessa versione, via da dieci minuti", () => {
    expect(decideSplash(input())).toEqual({
      kind: "breve",
      showVersion: false,
    });
  });

  test("niente splash: non installata, non è il primo caricamento, pagina pubblica, forma del computer", () => {
    expect(decideSplash(input({ installed: false })).kind).toBe("none");
    expect(decideSplash(input({ firstLoad: false })).kind).toBe("none");
    for (const path of [
      "/privacy",
      "/termini",
      "/desideri/abc",
      "/design-system",
    ]) {
      expect(decideSplash(input({ pathname: path })).kind).toBe("none");
    }
    for (const path of ["/oggi", "/accesso", "/onboarding", "/invito/abc"]) {
      expect(decideSplash(input({ pathname: path })).kind).not.toBe("none");
    }
    expect(decideSplash(input({ computerShape: true })).kind).toBe("none");
  });

  test("CA-7: entro 60 s niente splash, anche dopo un aggiornamento; a 60 s la lunga con la versione", () => {
    const state = { lastVersion: "0.0.1", lastLongDay: TODAY };
    expect(
      decideSplash(
        input({
          state: {
            ...state,
            lastHiddenAt: new Date(NOW - 59_000).toISOString(),
          },
        }),
      ).kind,
    ).toBe("none");
    expect(
      decideSplash(
        input({
          state: {
            ...state,
            lastHiddenAt: new Date(NOW - 60_000).toISOString(),
          },
        }),
      ),
    ).toEqual({ kind: "lunga", showVersion: true });
  });

  test("CA-6: versione diversa è lunga con la riga; poi, versione uguale, è breve", () => {
    expect(
      decideSplash(
        input({ state: { lastLongDay: TODAY, lastVersion: "0.0.1" } }),
      ),
    ).toEqual({ kind: "lunga", showVersion: true });
    expect(
      decideSplash(
        input({ state: { lastLongDay: TODAY, lastVersion: APP_VERSION } }),
      ),
    ).toEqual({ kind: "breve", showVersion: false });
  });

  test("CA-1, CA-5: nessuna lunga nel giorno dello splash è lunga, senza riga di versione", () => {
    expect(decideSplash(input({ state: {} }))).toEqual({
      kind: "lunga",
      showVersion: false,
    });
    expect(
      decideSplash(
        input({
          state: { lastLongDay: "2026-11-17", lastVersion: APP_VERSION },
        }),
      ),
    ).toEqual({ kind: "lunga", showVersion: false });
  });

  test("CA-12: il deposito non si legge: breve", () => {
    expect(decideSplash(input({ state: null }))).toEqual({
      kind: "breve",
      showVersion: false,
    });
  });

  test("tempi: breve 1400 e lunga 2900, ridotti 1080 e 1750", () => {
    expect(SPLASH_DURATION).toEqual({ breve: 1400, lunga: 2900 });
    expect(SPLASH_DURATION_REDUCED).toEqual({ breve: 1080, lunga: 1750 });
  });
});

test.describe("giorno dello splash e momento del giorno", () => {
  test("CA-5: il giorno cambia alle 04:00 di Roma", () => {
    expect(splashDayKey("2026-11-18T02:59:00Z")).toBe("2026-11-17");
    expect(splashDayKey("2026-11-18T03:00:00Z")).toBe("2026-11-18");
    // Cambio d'ora: il 25/10/2026 le 04:00 sono 03:00Z (ora solare)
    expect(splashDayKey("2026-10-25T01:59:00Z")).toBe("2026-10-24");
    expect(splashDayKey("2026-10-25T03:00:00Z")).toBe("2026-10-25");
    // Il 29/03/2026 le 04:00 sono 02:00Z (ora legale)
    expect(splashDayKey("2026-03-29T01:59:00Z")).toBe("2026-03-28");
    expect(splashDayKey("2026-03-29T02:00:00Z")).toBe("2026-03-29");
  });

  test("CA-26: dayMoment ai confini, anche nei giorni del cambio d'ora", () => {
    const expected = [
      ["04:59", "notte"],
      ["05:00", "mattina"],
      ["12:59", "mattina"],
      ["13:00", "pomeriggio"],
      ["18:59", "pomeriggio"],
      ["19:00", "sera"],
      ["21:59", "sera"],
      ["22:00", "notte"],
    ] as const;
    // 18/11/2026 ora solare (+1), 29/03/2026 e 25/10/2026 giorni del cambio
    const days = [
      ["2026-11-18", 1],
      ["2026-03-29", 2],
      ["2026-10-25", 1],
    ] as const;
    for (const [day, offset] of days) {
      for (const [time, moment] of expected) {
        const [hour, minute] = time.split(":").map(Number) as [number, number];
        const utc =
          Date.parse(`${day}T00:00:00Z`) +
          ((hour - offset) * 60 + minute) * 60_000;
        expect(dayMoment(utc), `${day} ${time}`).toBe(moment);
      }
    }
  });
});

type Sandbox = {
  attrs: Record<string, string>;
  session: Map<string, string>;
  local: Map<string, string>;
  /** The document goes away (`pagehide`) */
  leave: () => void;
  /** The document is shown (`pageshow`), from the back/forward cache or not */
  show: (persisted: boolean) => void;
  /** What `Splash` does at the end: takes `data-splash` away */
  finish: () => void;
};

/** Runs the script of the first frame as a browser would, with a fixed clock */
function runScript(options: {
  standalone: boolean;
  pathname?: string;
  width?: number;
  height?: number;
  local?: Record<string, string>;
  session?: Record<string, string>;
  localThrows?: boolean;
  /** The entrance of the sign-in page was already shown (#553, D-A20-1) */
  entranceSeen?: boolean;
}): Sandbox {
  const attrs: Record<string, string> = {};
  const session = new Map(Object.entries(options.session ?? {}));
  const local = new Map(Object.entries(options.local ?? {}));
  if (options.entranceSeen !== false) local.set("fn-accesso-entrata", "1");
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...args: [] | [number | string | Date]) {
      if (args.length === 0) super(NOW);
      else super(args[0] as number);
    }
    static override now(): number {
      return NOW;
    }
  }
  const storage = (map: Map<string, string>, throws = false) => ({
    getItem: (key: string) => {
      if (throws) throw new Error("storage shut");
      return map.has(key) ? map.get(key)! : null;
    },
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  });
  const pagehide: Array<() => void> = [];
  const pageshow: Array<(event: { persisted: boolean }) => void> = [];
  const sandbox: Record<string, unknown> = {
    document: {
      documentElement: {
        setAttribute: (name: string, value: string) =>
          void (attrs[name] = value),
        hasAttribute: (name: string) => name in attrs,
        removeAttribute: (name: string) => void delete attrs[name],
      },
      // Before hydration the splash has no attribute of its own
      querySelector: () => null,
    },
    addEventListener: (
      type: string,
      listener: (event: { persisted: boolean }) => void,
    ) => {
      if (type === "pagehide")
        pagehide.push(() => listener({ persisted: false }));
      if (type === "pageshow") pageshow.push(listener);
    },
    sessionStorage: storage(session),
    localStorage: storage(local, options.localThrows),
    location: { pathname: options.pathname ?? "/accesso" },
    innerWidth: options.width ?? 390,
    innerHeight: options.height ?? 844,
    navigator: { standalone: options.standalone },
    matchMedia: () => ({ matches: false }),
    Date: FixedDate,
    Intl,
    JSON,
    Object,
    isNaN,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(splashBootstrapScript(), sandbox);
  return {
    attrs,
    session,
    local,
    leave: () => pagehide.forEach((listener) => listener()),
    show: (persisted) =>
      pageshow.forEach((listener) => listener({ persisted })),
    finish: () => {
      delete attrs["data-splash"];
    },
  };
}

test.describe("script del primo fotogramma", () => {
  test("nell'app installata, primo caricamento: scrive data-splash e il segno d'avvio", () => {
    const result = runScript({ standalone: true });
    expect(result.attrs["data-splash"]).toBe("lunga");
    expect(result.attrs["data-splash-versione"]).toBeUndefined();
    expect(result.session.get(SPLASH_LAUNCH_KEY)).toBe("1");
  });

  test("se il documento se ne va con lo splash ancora acceso, il segno d'avvio torna indietro; a splash finito resta", () => {
    const early = runScript({ standalone: true });
    early.leave();
    expect(early.session.has(SPLASH_LAUNCH_KEY)).toBe(false);
    const done = runScript({ standalone: true });
    done.finish();
    done.leave();
    expect(done.session.get(SPLASH_LAUNCH_KEY)).toBe("1");
  });

  test("tornando dalla bfcache con lo splash ancora acceso, lo splash non riprende a metà", () => {
    const result = runScript({ standalone: true });
    result.show(false);
    expect(result.attrs["data-splash"]).toBe("lunga");
    result.show(true);
    expect(result.attrs["data-splash"]).toBeUndefined();
  });

  test("nella scheda del browser non scrive niente, nemmeno nel deposito", () => {
    const result = runScript({ standalone: false, entranceSeen: false });
    expect(result.attrs).toEqual({});
    expect(result.session.size).toBe(0);
    expect(result.local.size).toBe(0);
  });

  test("breve con lo stato di oggi; lunga con la riga dopo un aggiornamento", () => {
    const state = (version: string) =>
      JSON.stringify({ lastLongDay: TODAY, lastVersion: version });
    const same = runScript({
      standalone: true,
      local: { [SPLASH_STORAGE_KEY]: state(APP_VERSION) },
    });
    expect(same.attrs["data-splash"]).toBe("breve");
    const updated = runScript({
      standalone: true,
      local: { [SPLASH_STORAGE_KEY]: state("0.0.1") },
    });
    expect(updated.attrs["data-splash"]).toBe("lunga");
    expect(updated.attrs["data-splash-versione"]).toBe("1");
  });

  test("ricarica (segno d'avvio presente), pagina pubblica e forma del computer: niente", () => {
    expect(
      runScript({ standalone: true, session: { [SPLASH_LAUNCH_KEY]: "1" } })
        .attrs,
    ).toEqual({});
    expect(runScript({ standalone: true, pathname: "/privacy" }).attrs).toEqual(
      {},
    );
    expect(
      runScript({ standalone: true, width: 1280, height: 800 }).attrs,
    ).toEqual({});
    // Alta meno di 600: la forma del telefono, anche larga
    expect(
      runScript({ standalone: true, width: 1000, height: 500 }).attrs[
        "data-splash"
      ],
    ).toBe("lunga");
  });

  test("#553 D-A20-1: entrata dell'accesso da fare, niente splash su /accesso al telefono; altrove e al computer sì", () => {
    const first = { standalone: true, entranceSeen: false };
    expect(runScript(first).attrs).toEqual({});
    expect(
      runScript({ ...first, pathname: "/oggi" }).attrs["data-splash"],
    ).toBe("lunga");
    expect(runScript({ ...first, width: 1280, height: 800 }).attrs).toEqual({});
  });

  test("CA-12: il deposito che lancia un errore dà la breve", () => {
    const result = runScript({ standalone: true, localThrows: true });
    expect(result.attrs["data-splash"]).toBe("breve");
  });
});
