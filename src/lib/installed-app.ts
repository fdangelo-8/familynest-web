/**
 * The test of «installed app» on a window (#507 F6, specification 507 §5):
 * `display-mode` standalone or fullscreen, `navigator.standalone` (iPhone) or
 * the native shell (its mark is added by N0, #591, here and only here).
 *
 * It is written as it is in the script of the first frame
 * (`splashBootstrapScript`), so it must stay self-contained: no import, no
 * outer variable and no check of `typeof window` (the build of the server
 * would turn it into a constant). It takes the window as a parameter.
 */
export function detectInstalledApp(win: Window): boolean {
  try {
    const standalone = (win.navigator as Navigator & { standalone?: boolean })
      .standalone;
    if (standalone === true) return true;
    if (typeof win.matchMedia !== "function") return false;
    return (
      win.matchMedia("(display-mode: standalone)").matches ||
      win.matchMedia("(display-mode: fullscreen)").matches
    );
  } catch {
    return false;
  }
}

/**
 * True when the page runs as the installed app and not in a browser tab. On
 * the server it is always false. It holds at every width: the splash looks at
 * the shape of the window on top of this.
 */
export function isInstalledApp(): boolean {
  return typeof window !== "undefined" && detectInstalledApp(window);
}
