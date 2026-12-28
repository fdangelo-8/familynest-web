import { dayPath, expect, openComputer, test } from "../fixtures/calendario-computer";

const CASES = [
  { id: "w1024", width: 1024, percent: 100 },
  { id: "w1040", width: 1040, percent: 100 },
  { id: "w1280panel", width: 1280, percent: 100, panel: true },
  { id: "w1280t150", width: 1280, percent: 150 },
  { id: "w1440t175", width: 1440, percent: 175 },
  { id: "d1280t150", width: 1280, percent: 150, day: 10 },
  { id: "d1280wed150", width: 1280, percent: 150, day: 9 },
  { id: "d1280wed175", width: 1280, percent: 175, day: 9 },
  { id: "d1280wed200", width: 1280, percent: 200, day: 9 },
];

for (const item of CASES) {
  test(`verifica ${item.id}`, async ({ page, baseURL, week }, info) => {
    await openComputer(page, baseURL, week.nest, {
      lens: "io",
      width: item.width,
      ...(item.day ? { path: dayPath(item.day) } : {}),
    });
    await page.evaluate((value) => {
      document.documentElement.style.fontSize = `${value}%`;
      window.dispatchEvent(new Event("resize"));
    }, item.percent);
    if (item.panel) {
      await page.getByRole("link", { name: /Spesa grande/ }).click();
    }
    await page.waitForTimeout(1500);
    const report = await page.evaluate(() => {
      const out: string[] = [];
      for (const time of document.querySelectorAll(
        ".blocco-orario--settimana:not(.blocco-orario--insieme) .blocco-orario__ora",
      )) {
        const style = getComputedStyle(time);
        const box = time.getBoundingClientRect();
        if (style.clipPath !== "none" || box.width < 5)
          out.push(`ora nascosta ${time.textContent}`);
        if (time.scrollWidth > time.parentElement!.clientWidth)
          out.push(`ora tagliata ${time.textContent}`);
      }
      for (const free of document.querySelectorAll(".blocco-orario--insieme")) {
        const column = (free as HTMLElement).offsetParent!;
        for (const words of free.children) {
          const a = words.getBoundingClientRect();
          for (const other of column.querySelectorAll(
            ".blocco-orario:not(.blocco-orario--insieme)",
          )) {
            const b = other.getBoundingClientRect();
            if (
              a.top < b.bottom - 0.5 &&
              a.bottom > b.top + 0.5 &&
              a.left < b.right &&
              a.right > b.left
            )
              out.push(`coperto ${words.textContent} da ${other.textContent}`);
          }
        }
      }
      const free = document.querySelector(".blocco-orario--insieme");
      free?.scrollIntoView({ block: "center" });
      out.push(
        `insieme=${document.querySelectorAll(".blocco-orario--insieme").length}`,
      );
      return out;
    });
    await page.screenshot({ path: info.outputPath(`${item.id}.png`) });
    console.log(`VERIFICA ${item.id} ${JSON.stringify(report)}`);
    expect(report.filter((line) => !line.startsWith("insieme="))).toEqual([]);
  });
}
