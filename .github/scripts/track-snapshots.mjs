// Preloaded with `node --import` by the visual-baseline workflow when `pulisci`
// is on (#682). Playwright 1.64 has no option to report unused references, but
// every `toHaveScreenshot` / `toMatchSnapshot` first asks `fs.existsSync` for
// its expected file, whether it then matches, differs or is missing. Those
// paths are appended to SNAPSHOT_LOG; `visual-orphans.mjs` reads them.
import fs from "node:fs";

const log = process.env.SNAPSHOT_LOG;

if (log) {
  const original = fs.existsSync;
  fs.existsSync = (path) => {
    if (typeof path === "string" && path.includes("/__screenshots__/")) {
      fs.appendFileSync(log, `${path}\n`);
    }
    return original(path);
  };
}
