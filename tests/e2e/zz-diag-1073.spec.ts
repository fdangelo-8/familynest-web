import { expect, test } from "@playwright/test";
import { signInAs, usersConfigured } from "../fixtures/auth";

// TEMPORARY probe for #1073, removed before the pull request is opened. It only
// prints what the two flaky tests can see at the moment they look.

test("diag /oggi: opacità del contenuto quando il main è visibile", async ({
  page,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile" || !usersConfigured("A"));
  test.setTimeout(240_000);
  await signInAs(page.context(), baseURL as string, "A");
  const seen: string[] = [];
  for (let run = 0; run < 20; run += 1) {
    await page.goto("/oggi");
    await expect(page.getByRole("main")).toBeVisible();
    seen.push(
      await page.evaluate(() => {
        const fade = document.querySelector("main .entra-dissolvenza");
        const busy = document.querySelectorAll('main [aria-busy="true"]');
        return `busy=${busy.length} opacity=${fade ? getComputedStyle(fade).opacity : "-"}`;
      }),
    );
  }
  console.log("[DIAG-oggi]", JSON.stringify(seen));
});

test("diag /nest: dove sta il secondo titolo", async ({
  page,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop" || !usersConfigured("B2"));
  test.setTimeout(400_000);
  await signInAs(page.context(), baseURL as string, "B2");
  await page.addInitScript(() => {
    const found = new Set<string>();
    (window as unknown as { diag: Set<string> }).diag = found;
    new MutationObserver(() => {
      const shown = Array.from(document.querySelectorAll("main h2")).some(
        (h) =>
          /Persone\s*3/.test(h.textContent ?? "") &&
          h.getClientRects().length > 0,
      );
      const titles = document.querySelectorAll("h1");
      if (!shown || titles.length < 2) return;
      found.add(
        Array.from(titles)
          .map((title) => {
            const chain: string[] = [];
            for (
              let el: Element | null = title;
              el && el !== document.body;
              el = el.parentElement
            ) {
              chain.push(
                `${el.tagName}#${el.id}.${el.className}${el.hasAttribute("hidden") ? "[hidden]" : ""}[${el.getAttribute("style") ?? ""}]`,
              );
            }
            return chain.join(" < ");
          })
          .join(" || "),
      );
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
  const client = await page.context().newCDPSession(page);
  const seen = new Map<string, number>();
  for (let run = 0; run < 60; run += 1) {
    await client.send("Emulation.setCPUThrottlingRate", {
      rate: run < 30 ? 1 : 5,
    });
    await page.goto("/nest");
    await expect(
      page.getByRole("heading", { level: 2, name: "Persone 3" }),
    ).toBeVisible();
    const states = await page.evaluate(() =>
      Array.from((window as unknown as { diag: Set<string> }).diag),
    );
    for (const state of states) seen.set(state, (seen.get(state) ?? 0) + 1);
  }
  console.log("[DIAG-nest]", JSON.stringify(Array.from(seen)));
});
