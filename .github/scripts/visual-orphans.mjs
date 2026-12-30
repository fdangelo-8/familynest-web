// Deletes the visual references that no test used in this run (#682). Run from
// the repository root, only after a fully successful test run:
//   SPEC="..." node .github/scripts/visual-orphans.mjs <log of track-snapshots>
// It deletes:
// - inside a spec folder, only if the run used at least one reference of that
//   folder (so a spec that was not launched, or was wholly skipped, is kept);
// - the folder of a spec file that no longer exists, only on a full run.
// When in doubt it keeps the file, or stops without deleting anything.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";

const ROOT = "tests/visual/__screenshots__";

function fail(message) {
  console.error(`::error::${message} Nessun riferimento cancellato.`);
  process.exit(1);
}

const log = process.argv[2];
if (!log || !existsSync(log)) fail("Elenco dei riferimenti usati non trovato.");

// The log holds paths inside the container: keep the part relative to the repo.
const used = new Set(
  readFileSync(log, "utf8")
    .split("\n")
    .filter((line) => line.includes(`${ROOT}/`))
    .map((line) => line.slice(line.indexOf(`${ROOT}/`))),
);
if (used.size === 0) fail("Nessun riferimento usato risulta registrato.");

// Sanity check of the tracking: whatever the run wrote must be in the list.
const written = execFileSync(
  "git",
  [
    "status",
    "--porcelain",
    "-z",
    "--no-renames",
    "--untracked-files=all",
    "--",
    ROOT,
  ],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
)
  .split("\0")
  .filter((entry) => entry && !entry.slice(0, 2).includes("D"))
  .map((entry) => entry.slice(3));
const untracked = written.filter((file) => !used.has(file));
if (untracked.length > 0) {
  fail(`Riferimenti scritti ma non registrati: ${untracked.join(", ")}.`);
}

/** `<root>/<project>/<spec path>.spec.ts` of a reference, and its spec file. */
function specOf(file) {
  const match = file.slice(ROOT.length + 1).match(/^[^/]+\/(.+?\.spec\.ts)\//);
  if (!match) return null;
  return {
    folder: `${ROOT}/${match[0].slice(0, -1)}`,
    spec: `tests/${match[1]}`,
  };
}

const usedFolders = new Set([...used].map((file) => specOf(file)?.folder));
const fullRun = /^tests\/visual\/?$/.test((process.env.SPEC ?? "").trim());

const deleted = [];
const kept = [];
for (const entry of readdirSync(ROOT, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile() || !/\.(png|webp)$/.test(entry.name)) continue;
  const file = join(entry.parentPath, entry.name);
  if (used.has(file)) continue;
  const owner = specOf(file);
  if (!owner) continue;
  const orphan = existsSync(owner.spec)
    ? usedFolders.has(owner.folder)
    : fullRun;
  if (orphan) {
    unlinkSync(file);
    deleted.push(file);
  } else if (fullRun) {
    kept.push(file);
  }
}

const list = (files) => files.sort().map((file) => `- \`${file}\``);
const report = [
  `### Pulizia dei riferimenti: ${deleted.length} cancellati`,
  fullRun
    ? "Giro completo."
    : "Giro parziale: pulite solo le spec che hanno usato almeno un riferimento.",
  "Un test saltato non usa il suo riferimento: controlla ogni cancellazione prima di unirla.",
  ...list(deleted),
  ...(kept.length
    ? [
        "",
        "Tenuti, perché la spec esiste ma in questo giro non ha usato nessun riferimento:",
        ...list(kept),
      ]
    : []),
].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
}
