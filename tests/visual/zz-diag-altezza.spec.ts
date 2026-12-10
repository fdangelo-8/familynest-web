import { test } from "@playwright/test";

// TEMPORARY diagnostic (issue #730): the tile list example grows 22 px after
// the first paint of the page. Removed before the PR.

test("diagnostic: tile list after paint", async ({ browser }) => {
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
      const ul = document.querySelector('[data-testid="ds-tessere-elenco"]');
      if (!ul) return ["no ul"];
      const rows: string[] = [];
      const all = [ul, ...ul.querySelectorAll("*")];
      for (const e of all) {
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        rows.push(
          `${e.tagName}.${(e as HTMLElement).className?.toString?.().slice(0, 18)} w=${r.width.toFixed(1)} h=${r.height.toFixed(1)} ff=${cs.fontFamily.slice(0, 18)} fs=${cs.fontSize} lh=${cs.lineHeight} disp=${cs.display}`,
        );
      }
      const f = ul.closest("figure");
      rows.push(`figure h=${f?.getBoundingClientRect().height}`);
      rows.push(`H=${document.documentElement.scrollHeight}`);
      return rows;
    });
  const before = await dump();
  out.push(`BEFORE\n${before.join("\n")}`);
  // Only scrolling to the example, no screenshot
  await page.locator('[data-testid="ds-tessere-elenco"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const afterScroll = await dump();
  out.push(
    `AFTER SCROLL (diff lines)\n${afterScroll.filter((l, i) => l !== before[i]).join("\n")}`,
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot();
  await page.waitForTimeout(300);
  const afterShot = await dump();
  out.push(
    `AFTER VIEWPORT SHOT (diff lines)\n${afterShot.filter((l, i) => l !== before[i]).join("\n")}`,
  );
  await page.screenshot({ fullPage: true });
  await page.waitForTimeout(300);
  const afterFull = await dump();
  out.push(
    `AFTER FULL SHOT (diff lines)\n${afterFull.filter((l, i) => l !== before[i]).join("\n")}`,
  );
  console.log(out.join("\n"));
  await ctx.close();
});
