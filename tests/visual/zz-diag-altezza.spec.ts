import { test } from "@playwright/test";

// TEMPORARY diagnostic (issue #730): the first full-page screenshot changes
// the height of the gallery. Finds which block grows. Removed before the PR.

const FIXED_NOW = new Date("2026-10-20T15:00:00+02:00");

test("diagnostic: what the first screenshot changes", async ({ browser }) => {
  test.setTimeout(240_000);
  const out: string[] = [];
  for (const mode of ["disabled", "allow", "disabled-noclock"] as const) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "it-IT",
      timezoneId: "Europe/Rome",
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    if (mode !== "disabled-noclock") await page.clock.setFixedTime(FIXED_NOW);
    await page.goto("/design-system");
    await page.locator("h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const snap = () =>
      page.evaluate(() => ({
        h: document.documentElement.scrollHeight,
        ys: [...document.querySelectorAll("figure")].map((e) =>
          Math.round(e.getBoundingClientRect().bottom + window.scrollY),
        ),
      }));
    const anims = await page.evaluate(() =>
      document.getAnimations().map((a) => {
        const e = a.effect as KeyframeEffect | null;
        const t = e?.target as HTMLElement | null;
        return `${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty}|${t?.className}|${a.playState}`;
      }),
    );
    out.push(`[${mode}] animations before: ${JSON.stringify(anims)}`);
    let prev = await snap();
    out.push(`[${mode}] before h=${prev.h}`);
    for (let k = 0; k < 3; k++) {
      const buf = await page.screenshot({
        fullPage: true,
        animations: mode === "allow" ? "allow" : "disabled",
      });
      const now = await snap();
      out.push(
        `[${mode}] shot${k} image=${buf.readUInt32BE(20)} scrollHeight after=${now.h}`,
      );
      const at = now.ys.findIndex((y, i) => y !== prev.ys[i]);
      if (at >= 0) {
        out.push(
          `[${mode}] first differing block ${at}: bottom ${prev.ys[at]} -> ${now.ys[at]}`,
        );
        const html = await page.evaluate((i) => {
          const e = document.querySelectorAll("figure")[i];
          return e ? e.outerHTML.slice(0, 900) : "";
        }, at);
        out.push(html);
      }
      prev = now;
    }
    await ctx.close();
  }
  console.log(out.join("\n"));
});
