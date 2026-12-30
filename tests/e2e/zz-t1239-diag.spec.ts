import { expect, test, type Page } from "@playwright/test";
import {
  FIXED_NOW,
  answerConsent,
  connectFromEmptyState,
  openCalendars,
  withUser,
} from "../fixtures/calendari-collegati-visuale";
import { holdNavigation } from "../fixtures/held-navigation";
import { withNestA } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// TEMPORARY (#1239): diagnosis of the unstable #932 loading test. Removed
// before the pull request is ready.

test.skip(!throwawayConfigured(), throwawaySkipReason);

const ADDRESS = /\/nest\?_rsc=/;

const dump = (page: Page) =>
  page.evaluate(() => ({
    url: location.pathname,
    loading: [...document.querySelectorAll("*")]
      .filter(
        (node) =>
          node.childElementCount === 0 &&
          node.textContent === "Caricamento in corso",
      )
      .map((node) => node.closest("main")?.className),
    skeleton: document.querySelectorAll(
      '[data-testid="barra-alto-sotto-scheletro"]',
    ).length,
    nest: document.querySelectorAll(".pagina--nest").length,
  }));

test("diag sync held: what the «collegato» shot would see", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "mobile only");
  await page.clock.setFixedTime(FIXED_NOW);
  await withUser(page, async () => {
    let letGo: () => void = () => {};
    const gate = new Promise<void>((resolve) => (letGo = resolve));
    await page.route(/\/calendari-collegati\/sincronizza$/, async (route) => {
      await gate;
      await route.continue();
    });
    await openCalendars(page, "empty");
    await connectFromEmptyState(page, "Outlook");
    await answerConsent(page);
    await expect(
      page.getByText("collegato. Scegli quali calendari"),
    ).toBeVisible();
    console.log(`DIAG sync held: ${await page.locator("main").innerText()}`);
    letGo();
    await expect(page.getByText(/· aggiornato adesso$/)).toBeVisible();
  });
});

for (const forced of [false, true]) {
  for (let turn = 0; turn < (forced ? 1 : 8); turn += 1) {
    test(`diag ${forced ? "forced" : "natural"} ${turn}`, async ({
      page,
      baseURL,
    }, info) => {
      test.skip(info.project.name !== "desktop", "desktop only");
      await withNestA(async (nest) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await nest.marco.signInContext(page.context(), baseURL as string);
        const log: string[] = [];
        const started = Date.now();
        const note = (text: string) =>
          log.push(`${Date.now() - started} ${text}`);
        page.on("request", (request) => {
          if (!ADDRESS.test(request.url())) return;
          const headers = request.headers();
          note(
            `request prefetch=${headers["next-router-prefetch"]} segment=${headers["next-router-segment-prefetch"]}`,
          );
        });
        page.on("requestfinished", (request) => {
          if (!ADDRESS.test(request.url())) return;
          note(
            `finished segment=${request.headers()["next-router-segment-prefetch"]}`,
          );
        });
        const { release, clickWhenReady } = await holdNavigation(page, ADDRESS);
        let letGo: () => void = () => {};
        const gate = new Promise<void>((resolve) => (letGo = resolve));
        if (forced) {
          await page.route(ADDRESS, async (route) => {
            const segment = route.request().headers()[
              "next-router-segment-prefetch"
            ];
            if (!segment) return route.fallback();
            if (segment !== "/_tree") await gate;
            await route.continue();
          });
          await page.route(/\/rest\/v1\//, async (route) => {
            await gate;
            await route.continue();
          });
        }
        await page.goto("/spazi");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        note(`before click ${JSON.stringify(await dump(page))}`);
        await clickWhenReady(
          page
            .getByTestId("barra-laterale")
            .getByRole("link", { name: /Il tuo Nest/ }),
        );
        note("clicked");
        await expect(page.getByText("Caricamento in corso")).toBeAttached();
        note(`attached ${JSON.stringify(await dump(page))}`);
        const skeleton = page.getByTestId("barra-alto-sotto-scheletro");
        const seen = await expect(skeleton)
          .toBeVisible()
          .then(() => true)
          .catch(() => false);
        note(`skeleton ${seen} ${JSON.stringify(await dump(page))}`);
        console.log(`DIAG ${info.title}\n${log.join("\n")}`);
        letGo();
        release();
        await page.unrouteAll({ behavior: "ignoreErrors" });
      });
    });
  }
}
