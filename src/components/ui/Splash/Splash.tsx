"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { APP_VERSION } from "@/lib/app-version";
import { splashDayKey } from "@/lib/datetime";
import { isInstalledApp } from "@/lib/installed-app";
import {
  SPLASH_DURATION,
  SPLASH_DURATION_REDUCED,
  SPLASH_SKIP_MS,
  writeSplashState,
  type SplashKind,
} from "@/lib/splash";
import { SplashView } from "./SplashView";

/*
 * What the script of the first frame decided, read from `<html data-splash>`
 * (and `data-splash-versione`). The server does not know it, so the server
 * snapshot is `"pending"` (the markup with every part) and the client snapshot
 * follows right after hydration. `finished` closes it for the rest of the page.
 */
type Decision = "pending" | "off" | SplashKind | `${SplashKind}+versione`;

let finished = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readDecision(): Decision {
  if (finished) return "off";
  const html = document.documentElement;
  const kind = html.getAttribute("data-splash");
  if (kind !== "breve" && kind !== "lunga") return "off";
  return html.hasAttribute("data-splash-versione") ? `${kind}+versione` : kind;
}

/**
 * The touch that skips the splash must not reach the page: the splash is gone
 * after 150 ms, and the click of a finger held longer would land on the
 * control below. The click that ends this touch is stopped in the capture
 * phase. The block lasts until the finger is lifted (plus a moment for the
 * click that follows), so a later tap is never touched; if the lift never
 * comes, it expires by itself.
 */
function blockNextClick(): void {
  let expire = 0;
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const release = () => {
    window.removeEventListener("click", stop, true);
    window.removeEventListener("pointerdown", release, true);
    document.removeEventListener("visibilitychange", release);
    window.removeEventListener("pointerup", lifted, true);
    window.removeEventListener("pointercancel", lifted, true);
    window.clearTimeout(expire);
  };
  const lifted = () => {
    window.removeEventListener("pointerup", lifted, true);
    window.removeEventListener("pointercancel", lifted, true);
    window.clearTimeout(expire);
    expire = window.setTimeout(release, 100);
  };
  window.addEventListener("click", stop, true);
  // A new touch or leaving the app ends the block at once
  window.addEventListener("pointerdown", release, true);
  document.addEventListener("visibilitychange", release);
  window.addEventListener("pointerup", lifted, true);
  window.addEventListener("pointercancel", lifted, true);
  expire = window.setTimeout(release, 10_000);
}

/**
 * The splash of the installed app (#507 F6), mounted once in the root
 * document. The script of the first frame (`splashBootstrapScript`) has
 * already decided and written `data-splash` on `<html>`: here the markup is
 * the one of the server (every part), then, on the client, it keeps what this
 * launch uses or goes away. The end is a timer of the exact length, not
 * `animationend`, so a test can check it with the page clock. A touch or any
 * key skips it with a fade of `--durata-salto`; the touch does not reach the
 * page. It also keeps `lastHiddenAt` up to date when the app goes to the
 * background. It reads and writes nothing about people or the Nest.
 */
export function Splash() {
  const decision = useSyncExternalStore<Decision>(
    subscribe,
    readDecision,
    () => "pending",
  );
  const kind: SplashKind | null =
    decision === "pending" || decision === "off"
      ? null
      : decision.startsWith("lunga")
        ? "lunga"
        : "breve";
  const updated = decision.endsWith("+versione");
  const [skipping, setSkipping] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const skippedFrom = useRef<string | null>(null);
  const launchDay = useRef<string | null>(null);

  // The end. `<html data-splash>` is the contract with the script and the CSS:
  // this is the only place that takes it away.
  const finish = useCallback(() => {
    window.clearTimeout(timer.current);
    const html = document.documentElement;
    const was = html.getAttribute("data-splash");
    html.removeAttribute("data-splash");
    html.removeAttribute("data-splash-versione");
    // After a long splash the day and the version are known
    if (was === "lunga") {
      writeSplashState({
        lastLongDay: launchDay.current ?? splashDayKey(new Date()),
        lastVersion: APP_VERSION,
      });
    }
    finished = true;
    listeners.forEach((listener) => listener());
  }, []);

  // A timer of the exact length (the CSS ends at the same instant)
  useEffect(() => {
    if (kind === null) return;
    // The day of the decision, not the one of the end (a long one that starts
    // at 03:59:59 belongs to the day before)
    launchDay.current = splashDayKey(new Date());
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const length = (reduced ? SPLASH_DURATION_REDUCED : SPLASH_DURATION)[kind];
    timer.current = window.setTimeout(finish, length);
    return () => window.clearTimeout(timer.current);
  }, [kind, finish]);

  // Skip: freeze what is on screen and fade it out from there
  const skip = useCallback((touch = false) => {
    const root = rootRef.current;
    if (!root || skippedFrom.current !== null) return;
    if (touch) blockNextClick();
    skippedFrom.current = window.getComputedStyle(root).opacity;
    window.clearTimeout(timer.current);
    for (const animation of root.getAnimations({ subtree: true })) {
      animation.pause();
    }
    setSkipping(true);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!skipping || !root) return;
    const curve =
      window.getComputedStyle(root).getPropertyValue("--curva").trim() ||
      "ease";
    root.animate([{ opacity: skippedFrom.current ?? "1" }, { opacity: "0" }], {
      duration: SPLASH_SKIP_MS,
      easing: curve,
      fill: "forwards",
    });
    timer.current = window.setTimeout(finish, SPLASH_SKIP_MS);
    return () => window.clearTimeout(timer.current);
  }, [skipping, finish]);

  // Any key skips it (not the browser shortcuts)
  useEffect(() => {
    if (kind === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      skip();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [kind, skip]);

  // The moment the app goes to the background (for «niente splash se si torna
  // entro 1 minuto»). Only in the installed app: a tab writes nothing. Not
  // while the splash is on: the browser says «hidden» also when the document
  // goes away (a redirect), and the page that follows must have its splash —
  // the same condition as the `pagehide` of the script of the first frame.
  useEffect(() => {
    if (!isInstalledApp()) return;
    const onChange = () => {
      if (document.visibilityState !== "hidden") return;
      if (document.documentElement.hasAttribute("data-splash")) return;
      writeSplashState({ lastHiddenAt: new Date().toISOString() });
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  if (decision === "off") return null;
  return (
    <SplashView
      rootRef={rootRef}
      kind={kind ?? undefined}
      updated={kind === null ? undefined : updated}
      skipping={skipping}
      onPointerDown={() => skip(true)}
    />
  );
}
