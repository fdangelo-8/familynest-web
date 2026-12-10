import { test } from "@playwright/test";

// TEMPORARY diagnostic (issue #730): samples the gallery height and the
// position of every block over time, with several pages open at once to
// reproduce the load of the full suite. Removed before the pull request.

const FIXED_NOW = new Date("2026-10-20T15:00:00+02:00");

test("diagnostic: gallery height over time under load", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const ctxs = await Promise.all(
    Array.from({ length: 8 }, () =>
      browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: "it-IT",
        timezoneId: "Europe/Rome",
        reducedMotion: "reduce",
      }),
    ),
  );
  const results = await Promise.all(
    ctxs.map(async (ctx, n) => {
      const page = await ctx.newPage();
      await page.clock.setFixedTime(FIXED_NOW);
      await page.goto("/design-system");
      await page.locator("h1").waitFor();
      await page.evaluate(() => document.fonts.ready);
      const snap = () =>
        page.evaluate(() => ({
          h: document.documentElement.scrollHeight,
          fonts: [...document.fonts].map((f) => f.status).join(","),
          ys: [...document.querySelectorAll("section, figure")].map((e) =>
            Math.round(e.getBoundingClientRect().bottom + window.scrollY),
          ),
        }));
      const first = await snap();
      const log: string[] = [`p${n} first h=${first.h} fonts=${first.fonts}`];
      for (let i = 0; i < 60; i++) {
        const s = await snap();
        if (s.h !== first.h) {
          const at = s.ys.findIndex((y, k) => y !== first.ys[k]);
          log.push(
            `p${n} t=${i * 100}ms h=${s.h} first-diff-block=${at} (${s.ys[at]} vs ${first.ys[at]})`,
          );
          const html = await page.evaluate((k) => {
            const e = document.querySelectorAll("section, figure")[k];
            return e ? e.outerHTML.slice(0, 600) : "";
          }, at);
          log.push(html);
          first.h = s.h;
          first.ys = s.ys;
        }
        await page.waitForTimeout(100);
      }
      for (let k = 0; k < 3; k++) {
        const buf = await page.screenshot({
          fullPage: true,
          animations: "disabled",
        });
        log.push(`p${n} shot${k} height=${buf.readUInt32BE(20)}`);
      }
      return log.join("\n");
    }),
  );
  console.log(results.join("\n"));
  await Promise.all(ctxs.map((c) => c.close()));
});
