/**
 * Splash of the installed app (#507 F6, specification 507 §1, §2, §4, §6).
 * Only logic and constants live here: the markup and the movement are in
 * `components/ui/Splash` and `components.css`.
 *
 * What is kept on the device: one entry in `localStorage`, `fn-splash-v1`,
 * with `lastHiddenAt` (instant), `lastLongDay` (the «day of the splash») and
 * `lastVersion`; and one sign in `sessionStorage`, `fn-splash-launch`, that
 * says the launch already had its first load. No name, no id, no Nest.
 */

import { ACCESS_ENTRANCE_KEY } from "./access-entrance-key";
import { TIME_ZONE } from "./i18n/config";
import { APP_VERSION } from "./app-version";
import { detectInstalledApp } from "./installed-app";

export const SPLASH_STORAGE_KEY = "fn-splash-v1";
export const SPLASH_LAUNCH_KEY = "fn-splash-launch";

export type SplashKind = "breve" | "lunga";

/** Length of each splash, in ms: the same as `--durata-splash-*` in the CSS. */
export const SPLASH_DURATION: Record<SplashKind, number> = {
  breve: 1400,
  lunga: 2900,
};
/** The same, with reduced motion (`--durata-splash-*-ridotto`). */
export const SPLASH_DURATION_REDUCED: Record<SplashKind, number> = {
  breve: 1080,
  lunga: 1750,
};
/** Fade of a skip (`--durata-salto`). */
export const SPLASH_SKIP_MS = 150;

/**
 * Public pages: no splash (they are not the app). `/accesso`, `/onboarding`,
 * `/invito/…` and the pages of the app have it.
 */
export const SPLASH_PUBLIC_PATHS: readonly string[] = [
  "/privacy",
  "/termini",
  "/desideri",
  "/design-system",
  "/fornitore-finto",
];

export type SplashState = {
  lastHiddenAt?: string;
  lastLongDay?: string;
  lastVersion?: string;
};

export type SplashInput = {
  installed: boolean;
  /** First load of this launch (no `fn-splash-launch` yet) */
  firstLoad: boolean;
  pathname: string;
  publicPaths: readonly string[];
  /** 900 px wide and 600 px high or more (D8): no splash (D-F6-5) */
  computerShape: boolean;
  /** `null` when the local storage cannot be read: short splash */
  state: SplashState | null;
  nowMs: number;
  /** `splashDayKey` of `nowMs` */
  dayKey: string;
  version: string;
};

export type SplashDecision = {
  kind: "none" | SplashKind;
  /** Long splash after an update: shows «Aggiornata alla versione …» */
  showVersion: boolean;
};

/**
 * The table of §1: the first rule that holds wins. Pure, and self-contained
 * on purpose (no import, no outer variable): `splashBootstrapScript` writes
 * its source in the first frame of every page, so the page and the tests use
 * the very same rule.
 */
export function decideSplash(input: SplashInput): SplashDecision {
  const none: SplashDecision = { kind: "none", showVersion: false };
  if (!input.installed) return none;
  if (!input.firstLoad) return none;
  for (const prefix of input.publicPaths) {
    if (input.pathname === prefix || input.pathname.indexOf(prefix + "/") === 0)
      return none;
  }
  if (input.computerShape) return none;
  const state = input.state;
  if (state === null) return { kind: "breve", showVersion: false };
  if (typeof state.lastHiddenAt === "string") {
    const hiddenAt = Date.parse(state.lastHiddenAt);
    const elapsed = input.nowMs - hiddenAt;
    if (!isNaN(hiddenAt) && elapsed >= 0 && elapsed < 60000) return none;
  }
  if (
    typeof state.lastVersion === "string" &&
    state.lastVersion !== input.version
  )
    return { kind: "lunga", showVersion: true };
  if (state.lastLongDay !== input.dayKey)
    return { kind: "lunga", showVersion: false };
  return { kind: "breve", showVersion: false };
}

/**
 * Script of the first frame, the first thing of the `<body>` of every page
 * (`RootDocument`). In the installed
 * app, on the first load of a launch, it decides the splash and writes the
 * answer on `<html>` (`data-splash`, and `data-splash-versione` for the line
 * of the version), so the CSS covers the screen from the first paint, before
 * any script of the app. Elsewhere it does nothing and writes nothing.
 */
export function splashBootstrapScript(): string {
  const config = JSON.stringify({
    storageKey: SPLASH_STORAGE_KEY,
    launchKey: SPLASH_LAUNCH_KEY,
    version: APP_VERSION,
    publicPaths: SPLASH_PUBLIC_PATHS,
    timeZone: TIME_ZONE,
    entranceKey: ACCESS_ENTRANCE_KEY,
  });
  return (
    "(function(c){" +
    `var detectInstalledApp=${detectInstalledApp.toString()};` +
    `var decideSplash=${decideSplash.toString()};` +
    "try{" +
    "if(!detectInstalledApp(window))return;" +
    "var first=false;" +
    "try{if(sessionStorage.getItem(c.launchKey)===null){first=true;sessionStorage.setItem(c.launchKey,'1')}}catch(e){}" +
    // D-A20-1 (#553): when the entrance of the sign-in page is to be shown
    // (phone shape, first time), no splash before it.
    "try{if(location.pathname==='/accesso'&&!(innerWidth>=900&&innerHeight>=600)&&localStorage.getItem(c.entranceKey)===null)return}catch(e){}" +
    "var state=null;" +
    "try{var raw=localStorage.getItem(c.storageKey);var parsed=raw?JSON.parse(raw):{};state=parsed&&typeof parsed==='object'?parsed:{}}catch(e){state=null}" +
    "var now=Date.now();var p={};" +
    "new Intl.DateTimeFormat('en-GB',{timeZone:c.timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).forEach(function(x){p[x.type]=x.value});" +
    "var d=new Date(Date.UTC(+p.year,+p.month-1,+p.day-(+p.hour<4?1:0)));" +
    "var dayKey=d.getUTCFullYear()+'-'+('0'+(d.getUTCMonth()+1)).slice(-2)+'-'+('0'+d.getUTCDate()).slice(-2);" +
    "var r=decideSplash({installed:true,firstLoad:first,pathname:location.pathname,publicPaths:c.publicPaths,computerShape:innerWidth>=900&&innerHeight>=600,state:state,nowMs:now,dayKey:dayKey,version:c.version});" +
    "if(r.kind!=='none'){var h=document.documentElement;h.setAttribute('data-splash',r.kind);if(r.showVersion)h.setAttribute('data-splash-versione','1');" +
    // A document that goes away while the splash is still on (the redirect of a
    // page that answers late, to /onboarding or /accesso) gives the launch back:
    // the page that follows has the splash, whole.
    "if(first)addEventListener('pagehide',function(){try{if(h.hasAttribute('data-splash'))sessionStorage.removeItem(c.launchKey)}catch(e){}});" +
    // Back from the back/forward cache with the splash still on: it is not
    // taken up half way (the attribute is also on the splash after hydration).
    "addEventListener('pageshow',function(e){if(!e.persisted||!h.hasAttribute('data-splash'))return;h.removeAttribute('data-splash');var s=document.querySelector('.splash[data-splash]');if(s)s.removeAttribute('data-splash')})}" +
    "}catch(e){}" +
    `})(${config});`
  );
}

/** The saved state; `null` when the storage cannot be read. Never throws. */
export function readSplashState(): SplashState | null {
  try {
    const raw = window.localStorage.getItem(SPLASH_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object") return {};
    const value = parsed as Record<string, unknown>;
    const state: SplashState = {};
    if (typeof value.lastHiddenAt === "string")
      state.lastHiddenAt = value.lastHiddenAt;
    if (typeof value.lastLongDay === "string")
      state.lastLongDay = value.lastLongDay;
    if (typeof value.lastVersion === "string")
      state.lastVersion = value.lastVersion;
    return state;
  } catch {
    return null;
  }
}

/** Merges `patch` into the saved state. Never throws (the storage may be shut). */
export function writeSplashState(patch: SplashState): void {
  try {
    const current = readSplashState() ?? {};
    window.localStorage.setItem(
      SPLASH_STORAGE_KEY,
      JSON.stringify({ ...current, ...patch }),
    );
  } catch {
    // Nothing to do: the next launch just gets the short splash.
  }
}
