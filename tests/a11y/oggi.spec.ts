import {
  busy,
  ev,
  expect,
  expectAccessible,
  failReads,
  holdReads,
  open,
  READ_EVENTS,
  test,
} from "../fixtures/oggi";

// Oggi A1a (#534): axe in the states of the page (normal, empty, loading,
// error), keyboard order and touch areas. The data is real (a throwaway Nest
// built by the fixture); the clock is stopped on Tuesday 15:52.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.describe("axe", () => {
  test("normale: lente «Nest» con impegni", async ({ page, baseURL, casa }) => {
    await ev(casa, "Marco", {
      title: "Call con Acme",
      from: "16:30",
      to: "17:30",
    });
    await ev(casa, "Marco", {
      title: "Yoga",
      from: "18:00",
      to: "19:00",
      members: ["Laura"],
    });
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await expect(page.getByText("Call con Acme").first()).toBeVisible();
    await expectAccessible(page, "normale Nest");
  });

  test("normale: lente «Io»", async ({ page, baseURL, casa }) => {
    await ev(casa, "Marco", {
      title: "Call con Acme",
      from: "16:30",
      to: "17:30",
    });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(page.getByText("Call con Acme").first()).toBeVisible();
    await expectAccessible(page, "normale Io");
  });

  test("vuoto: giornata senza impegni", async ({ page, baseURL, casa }) => {
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await expect(page.getByText("Nessun impegno").first()).toBeVisible();
    await expectAccessible(page, "giornata vuota");
  });

  test("caricamento", async ({ page, baseURL, casa }) => {
    const held = await holdReads(page);
    await open(page, baseURL, casa, "Marco", { settle: false, pause: false });
    await expect(busy(page).first()).toBeVisible();
    await expectAccessible(page, "caricamento");
    held.release();
  });

  test("errore di tutta la pagina", async ({ page, baseURL, casa }) => {
    await failReads(page, [READ_EVENTS]);
    await open(page, baseURL, casa, "Marco", { settle: false, pause: false });
    await expect(
      page.getByText("Non riusciamo a caricare la giornata").first(),
    ).toBeVisible({ timeout: 20_000 });
    await expectAccessible(page, "errore di caricamento");
  });
});

test.describe("tastiera e tocco", () => {
  test("il fuoco attraversa la pagina senza trappole e ogni controllo è da 44 px", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    await ev(casa, "Marco", {
      title: "Call con Acme",
      from: "16:30",
      to: "17:30",
    });
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await expect(page.getByText("Call con Acme").first()).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());

    const seen = new Set<string>();
    let cycled = false;
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        return {
          id: `${el.tagName}|${el.getAttribute("aria-label") ?? ""}|${(el.textContent ?? "").trim().slice(0, 40)}|${Math.round(box.top + window.scrollY)}`,
          ring:
            (style.outlineStyle !== "none" &&
              parseFloat(style.outlineWidth) > 0) ||
            style.boxShadow !== "none",
          // Only the controls of the page: the shell has its own checks.
          small:
            el.closest("main") !== null &&
            (box.width < 43.5 || box.height < 43.5)
              ? `${Math.round(box.width)}x${Math.round(box.height)}`
              : null,
        };
      });
      if (info === null || seen.has(info.id)) {
        cycled = true;
        break;
      }
      seen.add(info.id);
      // The skip link of the shell is not the page's (it shows only on focus).
      if (info.id.includes("Vai al contenuto")) continue;
      expect(info.ring, `senza fuoco visibile: ${info.id}`).toBe(true);
      if (testInfo.project.name === "mobile") {
        expect(info.small, `area di tocco: ${info.id}`).toBeNull();
      }
    }
    expect(seen.size).toBeGreaterThan(3);
    expect(cycled).toBe(true);
  });
});
