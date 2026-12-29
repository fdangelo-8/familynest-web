import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

// The tolerance of the visual tests is in pixels, not a ratio of the image
// (#957): static checks on the files, no browser and no database.

const ROOT = process.cwd();
const CONFIG = "playwright.config.ts";
// Split, so that this file does not contain the forbidden word itself.
const RATIO_OPTION = ["maxDiff", "PixelRatio"].join("");
/** Highest tolerance a single shot may ask for. */
const MAX_PIXELS = 200;
const REASON = /^\s*\/\/ tolleranza: #\d+ \S/;

function tsFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return tsFiles(path);
      return /\.tsx?$/.test(entry.name) ? [path] : [];
    },
  );
}

const linesOf = (file: string) =>
  readFileSync(join(ROOT, file), "utf8").split("\n");

test.describe("tolleranza dei test visivi: controllo statico (#957)", () => {
  test("CA-1: la configurazione chiede 40 pixel e animazioni ferme", () => {
    const config = readFileSync(join(ROOT, CONFIG), "utf8");
    const block = /toHaveScreenshot:\s*\{([^}]*)\}/.exec(config)?.[1] ?? "";
    expect(block).toMatch(/\bmaxDiffPixels: 40\b/);
    expect(block).toMatch(/\banimations: "disabled"/);
    expect(block).not.toContain(RATIO_OPTION);
  });

  test("CA-2: nessun file chiede una tolleranza in percentuale", () => {
    const found = [CONFIG, ...tsFiles("tests")].flatMap((file) =>
      linesOf(file).flatMap((line, index) =>
        line.includes(RATIO_OPTION) ? [`${file}:${index + 1}`] : [],
      ),
    );
    expect(found, `${RATIO_OPTION} in: ${found.join(", ")}`).toEqual([]);
  });

  test("CA-3: ogni eccezione ha il motivo sopra e al massimo 200 pixel", () => {
    const wrong = tsFiles("tests/visual").flatMap((file) => {
      const lines = linesOf(file);
      return lines.flatMap((line, index) => {
        if (/^\s*(\/\/|\*)/.test(line) || !/\bmaxDiffPixels\b/.test(line))
          return [];
        const value = /\bmaxDiffPixels:\s*([\d_]+)\b/.exec(line)?.[1];
        const pixels = Number(value?.replaceAll("_", ""));
        const at = `${file}:${index + 1} (valore ${value ?? "non scritto"})`;
        if (value === undefined || pixels > MAX_PIXELS) return [at];
        return REASON.test(lines[index - 1] ?? "") ? [] : [at];
      });
    });
    expect(wrong, `eccezioni non valide: ${wrong.join(", ")}`).toEqual([]);
  });
});
