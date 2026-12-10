import { test } from "@playwright/test";

// TEMPORARY diagnostic (issue #730): the caption of the tile list example.
// Removed before the PR.

test("diagnostic: caption of the tile list", async ({ browser }) => {
  test.setTimeout(240_000);
  const out: string[] = [];
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await page.goto("/design-system");
  await page.locator("h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1000);
  const dump = () =>
    page.evaluate(() => {
      const caps = [...document.querySelectorAll("figcaption")];
      const target = caps.find((c) => c.textContent?.startsWith("Tile · tessere in elenco"));
      const rows: string[] = [];
      if (target) {
        const r = target.getBoundingClientRect();
        const cs = getComputedStyle(target);
        const range = document.createRange();
        range.selectNodeContents(target);
        const lines = [...range.getClientRects()].map((q) => `${q.width.toFixed(1)}x${q.height.toFixed(1)}@${q.top.toFixed(0)}`);
        rows.push(`caption w=${r.width.toFixed(1)} h=${r.height.toFixed(1)} ff=${cs.fontFamily} fs=${cs.fontSize} lh=${cs.lineHeight} ws=${cs.whiteSpace} ow=${cs.overflowWrap} rects=${lines.join(",")} scrollW=${target.scrollWidth}`);
      }
      const multi = caps.filter((c) => c.getBoundingClientRect().height > 30).map((c) => c.textContent?.slice(0, 30));
      rows.push(`two-line captions: ${multi.length} ${JSON.stringify(multi.slice(0, 12))}`);
      rows.push(`H=${document.documentElement.scrollHeight}`);
      return rows;
    });
  out.push(`BEFORE\n${(await dump()).join("\n")}`);
  await page.screenshot({ fullPage: true });
  await page.waitForTimeout(300);
  out.push(`AFTER FULL SHOT\n${(await dump()).join("\n")}`);
  console.log(out.join("\n"));
  await ctx.close();
});
