import { expect, test } from "@playwright/test";
import { openAs, withNestA } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// TEMPORARY probe for #981: records every moment in which the text appears
// in two elements and prints the ancestors of each one.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.skip(!throwawayConfigured(), throwawaySkipReason);

test("probe 981: doppio «Invito non ancora mandato»", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(400_000);
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __seen: string[] }).__seen = seen;
    const text = "Invito non ancora mandato";
    const scan = () => {
      const hits: Element[] = [];
      for (const el of document.querySelectorAll("body *")) {
        if (
          el.children.length === 0 &&
          !["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName) &&
          el.textContent?.includes(text)
        ) {
          hits.push(el);
        }
      }
      if (document.querySelectorAll("main").length > 1) {
        seen.push("DOUBLE MAIN");
      }
      if (hits.length >= 2) {
        const desc = hits.map((el) => {
          const path: string[] = [];
          for (let n: Element | null = el; n; n = n.parentElement) {
            path.push(
              n.tagName.toLowerCase() +
                (n.className ? "." + String(n.className).split(" ")[0] : "") +
                (n.hasAttribute("aria-busy") ? "[aria-busy]" : ""),
            );
          }
          return path.join(" < ");
        });
        seen.push(desc.join("  ||  "));
      }
    };
    new MutationObserver(scan).observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  const found: string[] = [];
  await withNestA(
    async (nest) => {
      for (let i = 0; i < 100; i++) {
        await openAs(page, nest.marco, baseURL);
        await expect(
          page.getByText("Invito non ancora mandato").first(),
        ).toBeVisible();
        const n = await page.getByText("Invito non ancora mandato").count();
        const seen = await page.evaluate(
          () => (window as unknown as { __seen: string[] }).__seen,
        );
        if (n > 1) {
          const paths = await page
            .getByText("Invito non ancora mandato")
            .evaluateAll((els) =>
              els.map((el) => {
                const p: string[] = [];
                for (let x: Element | null = el; x; x = x.parentElement) {
                  p.push(
                    x.tagName.toLowerCase() +
                      (x.className
                        ? "." + String(x.className).split(" ")[0]
                        : "") +
                      (x.id ? "#" + x.id : "") +
                      (x.hasAttribute("hidden") ? "[hidden]" : ""),
                  );
                }
                return p.join(" < ");
              }),
            );
          found.push(`load ${i}: STABLE count ${n}: ${paths.join("  ||  ")}`);
        }
        for (const s of new Set(seen)) found.push(`load ${i}: ${s}`);
      }
    },
    { giorgia: "unsent" },
  );
  console.log("PROBE-981 " + (found.length ? found.join("\n") : "never seen"));
  expect(found, found.join("\n")).toEqual([]);
});
