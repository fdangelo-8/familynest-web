import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { addDays } from "../fixtures/casa";
import { holdNavigation } from "../fixtures/held-navigation";
import { at, d, ev, expect, h1, open, T, test } from "../fixtures/oggi";
import {
  asInstalledApp,
  box,
  momentLayer,
  openApp,
  PHONE,
  scene,
  scrollTo,
} from "../fixtures/oggi-a1c";
import { splash } from "../fixtures/splash";

// Oggi A1c (#1007): the scene, the top on the scene and the window of the
// computer (CA-1 … CA-11, CA-19, CA-20, CA-24). The phone tests run on the
// «mobile» project, the computer ones on «desktop».

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const onlyOn = (project: "mobile" | "desktop", current: string) =>
  test.skip(current !== project, `solo sul progetto ${project}`);

const collapsedBar = (page: Page) => page.getByTestId("testata-raccolta");

/** Enough rows to scroll the page by more than 130 px. */
async function fillDay(casa: Parameters<typeof ev>[0]) {
  for (let hour = 16; hour < 22; hour++) {
    await ev(casa, "Marco", {
      title: `Impegno ${hour}`,
      from: `${hour}:00`,
      to: `${hour}:30`,
    });
    await ev(casa, "Marco", {
      title: `Domani ${hour}`,
      day: d(1),
      from: `${hour}:00`,
      to: `${hour}:30`,
    });
  }
}

test.describe("telefono: la scena", () => {
  test.beforeEach(({}, info) => onlyOn("mobile", info.project.name));

  test("CA-1: il momento della scena e il saluto seguono l'ora di Roma", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.slow();
    const day = addDays(T, -7);
    await asInstalledApp(page, at(day, "12:00"));
    await casa.signIn(page, baseURL, "Marco");
    for (const [time, moment, greeting] of [
      ["04:59", "notte", "Buona notte"],
      ["05:00", "mattina", "Buongiorno"],
      ["12:59", "mattina", "Buongiorno"],
      ["13:00", "pomeriggio", "Buon pomeriggio"],
      ["18:59", "pomeriggio", "Buon pomeriggio"],
      ["19:00", "sera", "Buona sera"],
      ["21:59", "sera", "Buona sera"],
      ["22:00", "notte", "Buona notte"],
    ] as const) {
      await page.clock.setFixedTime(at(day, time));
      await page.goto("/oggi");
      await expect(momentLayer(page), time).toHaveAttribute(
        "data-momento",
        moment,
      );
      await expect(h1(page), time).toHaveText(new RegExp(`^${greeting}`));
    }
  });

  for (const [aspect, system] of [
    ["sistema", "dark"],
    ["scuro", "light"],
  ] as const) {
    test(`CA-2: con il tema scuro (${aspect}) la scena è sempre la notte`, async ({
      page,
      baseURL,
      casa,
    }) => {
      const day = addDays(T, -7);
      await page.emulateMedia({ colorScheme: system });
      if (aspect === "scuro") {
        const { error } = await casa.users["Marco"]!.admin.from("profiles")
          .update({ appearance: "dark" })
          .eq("id", casa.users["Marco"]!.id);
        if (error) throw new Error("Aspetto di prova non scritto");
      }
      await asInstalledApp(page, at(day, "12:00"));
      await casa.signIn(page, baseURL, "Marco");
      for (const [time, greeting] of [
        ["08:00", "Buongiorno"],
        ["15:52", "Buon pomeriggio"],
      ] as const) {
        await page.clock.setFixedTime(at(day, time));
        await page.goto("/oggi");
        await expect(momentLayer(page)).toHaveAttribute(
          "data-momento",
          "notte",
        );
        await expect(h1(page)).toHaveText(new RegExp(`^${greeting}`));
      }
    });
  }

  for (const motion of ["no-preference", "reduce"] as const) {
    test(`CA-3: alle 19:00 la scena diventa la sera da sola (${motion})`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await openApp(page, baseURL, casa, "Marco", at(T, "18:59"));
      await expect(momentLayer(page)).toHaveAttribute(
        "data-momento",
        "pomeriggio",
      );
      await page.clock.runFor(60_000);
      await expect(momentLayer(page)).toHaveAttribute("data-momento", "sera");
      const durations = await momentLayer(page).evaluate((layer) =>
        layer
          .getAnimations({ subtree: true })
          .map((animation) => animation.effect?.getTiming().duration),
      );
      expect(durations).toEqual(motion === "reduce" ? [] : [600]);
      // The animation of the new scene is one of opacity.
      const animated = await momentLayer(page).evaluate((layer) =>
        layer
          .getAnimations({ subtree: true })
          .flatMap((animation) =>
            (animation.effect as KeyframeEffect)
              .getKeyframes()
              .flatMap((frame) => Object.keys(frame)),
          ),
      );
      if (motion === "no-preference") expect(animated).toContain("opacity");
    });
  }

  test("CA-4 e CA-20: la scena sta in cima, il foglio sale di 24 px e i comandi sono sopra", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openApp(page, baseURL, casa);
    const picture = scene(page).locator("svg").locator("visible=true");
    await expect(picture).toHaveAttribute("viewBox", "0 0 390 300");
    const drawing = await box(picture);
    expect(drawing.width).toBe(PHONE.width);
    expect(Math.abs(drawing.height - 212)).toBeLessThanOrEqual(1);
    // The scene goes on 24 px under the sheet.
    const sceneBox = await box(scene(page));
    expect(Math.abs(sceneBox.height - 236)).toBeLessThanOrEqual(1);
    const mainBox = await box(page.getByRole("main"));
    expect(sceneBox.y).toBeGreaterThanOrEqual(mainBox.y);
    const sheet = await box(page.locator(".foglio-oggi"));
    expect(
      Math.abs(sceneBox.y + sceneBox.height - sheet.y - 24),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(sheet.y - mainBox.y - 212)).toBeLessThanOrEqual(1);

    const header = page.getByTestId("testata");
    for (const control of [
      header.getByRole("group"),
      header.getByRole("link", { name: "Cerca" }),
      header.getByRole("link", { name: /^Notifiche/ }),
    ]) {
      const found = await box(control);
      expect(found.width).toBeGreaterThanOrEqual(44);
      expect(found.height).toBeGreaterThanOrEqual(44);
      expect(found.y).toBeGreaterThanOrEqual(sceneBox.y);
      expect(found.y + found.height).toBeLessThanOrEqual(
        sceneBox.y + sceneBox.height,
      );
    }
    await expectDecorative(page);
  });

  test("#1007: a 390 il disegno sta dove lo mettono le tavole, con la collina sotto il foglio", async ({
    page,
    baseURL,
    casa,
  }) => {
    // Afternoon: the sun of the boards og1-02 and rt1-23.
    await openApp(page, baseURL, casa);
    const top = (await box(page.getByRole("main"))).y;
    const picture = scene(page).locator("svg").locator("visible=true");
    // viewBox y = screen y + 88 (specification 507 §A).
    const roof = await box(picture.locator("polygon"));
    expect(Math.abs(roof.y - top - 118)).toBeLessThanOrEqual(1);
    const sun = await box(picture.locator("circle").nth(1));
    expect(Math.abs(sun.y + sun.height / 2 - top - 84)).toBeLessThanOrEqual(1);
    const house = await box(picture.locator("rect").nth(1));
    expect(Math.abs(house.y - top - 143)).toBeLessThanOrEqual(1);
    // Under the drawing, in the corners of the sheet, the same colour as the
    // front hill just above: the pixels of two points, one over the other.
    const pixel = (x: number, y: number) =>
      page.screenshot({ clip: { x, y, width: 2, height: 2 }, scale: "css" });
    for (const x of [1, PHONE.width - 3]) {
      const hill = await pixel(x, top + 206);
      expect((await pixel(x, top + 214)).equals(hill), `x ${x}`).toBe(true);
    }
  });

  test("CA-5: dopo 120 px compare la barra raccolta e la scena non si vede più", async ({
    page,
    baseURL,
    casa,
  }) => {
    await fillDay(casa);
    await openApp(page, baseURL, casa);
    await scrollTo(page, 100);
    await expect(collapsedBar(page)).toBeHidden();
    await scrollTo(page, 130);
    const bar = collapsedBar(page);
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("group")).toBeVisible();
    await expect(bar.getByRole("link", { name: "Cerca" })).toBeVisible();
    await expect(bar.getByRole("link", { name: /^Notifiche/ })).toBeVisible();
    // The bar and the sheet cover the scene: it is on top nowhere.
    await expect
      .poll(() =>
        page.evaluate(() => {
          for (let y = 0; y < window.innerHeight; y += 2) {
            const hit = document.elementFromPoint(window.innerWidth / 2, y);
            if (hit?.closest('[data-testid="scena"]')) return y;
          }
          return null;
        }),
      )
      .toBeNull();
    await scrollTo(page, 0);
    await expect(collapsedBar(page)).toBeHidden();
  });

  for (const [motion, moved, name] of [
    ["no-preference", 30, "CA-6: la scena scorre a metà velocità"],
    ["reduce", 60, "CA-7: con il movimento ridotto la scena scorre piena"],
  ] as const) {
    test(name, async ({ page, baseURL, casa }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await fillDay(casa);
      await openApp(page, baseURL, casa);
      const sceneTop = (await box(scene(page))).y;
      const titleTop = (await box(h1(page))).y;
      await scrollTo(page, 60);
      await expect
        .poll(async () =>
          Math.abs(sceneTop - (await box(scene(page))).y - moved),
        )
        .toBeLessThanOrEqual(2);
      expect(
        Math.abs(titleTop - (await box(h1(page))).y - 60),
      ).toBeLessThanOrEqual(2);
    });
  }

  test("CA-8: nella scheda del browser non c'è la scena", async ({
    page,
    baseURL,
    casa,
  }) => {
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(page.getByTestId("scena")).toHaveCount(0);
    const header = page.getByTestId("testata");
    await expect(header).not.toHaveClass(/testata--scena/);
    await expect(header.getByRole("group")).toBeVisible();
    await expect(header.getByRole("link", { name: "Cerca" })).toBeVisible();
    await expect(
      header.getByRole("link", { name: /^Notifiche/ }),
    ).toBeVisible();
    const headerBox = await box(header);
    const title = await box(h1(page));
    expect(title.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height);
  });

  test("#1007: sulla scena l'anello del fuoco sta dentro il disco", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openApp(page, baseURL, casa, "Marco", at(T, "23:10"));
    const search = page
      .getByTestId("testata")
      .getByRole("link", { name: "Cerca" });
    await page.getByTestId("testata").getByRole("button").last().focus();
    await page.keyboard.press("Tab");
    await expect(search).toBeFocused();
    await expect(search).toHaveCSS("outline-style", "solid");
    await expect(search).toHaveCSS("outline-offset", "-4px");
  });

  for (const state of ["loading", "error"] as const) {
    test(`#1007: senza scena (${state === "loading" ? "scheletro di loading.tsx" : "error.tsx"}) la testata resta nel flusso`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await asInstalledApp(page, at(T, "15:52"));
      if (state === "error") {
        // Only Oggi asks this query: its render fails and `error.tsx` shows.
        await page.addInitScript(() => {
          const original = window.matchMedia.bind(window);
          window.matchMedia = (query: string) => {
            if (query.startsWith("(min-width: 768px)")) {
              throw new Error("forced render error");
            }
            return original(query);
          };
        });
      }
      await casa.signIn(page, baseURL, "Marco");
      let release = () => {};
      let title = page.getByRole("main").getByRole("heading", { level: 1 });
      if (state === "loading") {
        const held = await holdNavigation(page, /\/oggi\?_rsc=/);
        release = held.release;
        await page.goto("/spazi");
        await held.clickWhenReady(
          page.getByRole("link", { name: "Oggi", exact: true }),
        );
        // The address is already Oggi's while its skeleton is on screen.
        await expect(page).toHaveURL(/\/oggi$/);
        title = page.locator('main [aria-busy="true"]').first();
      } else {
        await page.goto("/oggi");
      }
      await expect(title).toBeVisible();
      await expect(splash(page)).toHaveCount(0);
      const header = page.getByTestId("testata");
      await expect(header).not.toHaveClass(/testata--scena/);
      const headerBox = await box(header);
      expect((await box(title)).y).toBeGreaterThanOrEqual(
        headerBox.y + headerBox.height,
      );
      release();
    });
  }

  test("CA-9: tablet in verticale con la scena larga, finestra bassa con quella del telefono", async ({
    page,
    baseURL,
    casa,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await openApp(page, baseURL, casa);
    const picture = scene(page).locator("svg").locator("visible=true");
    await expect(picture).toHaveAttribute("viewBox", "0 0 768 300");
    expect((await box(picture)).width).toBe(768);
    // Board tablet/verticale/06: the whole drawing, the sheet at about 277.
    const sheet = await box(page.locator(".foglio-oggi"));
    const mainBox = await box(page.getByRole("main"));
    expect(Math.abs(sheet.y - mainBox.y - 276)).toBeLessThanOrEqual(1);
    // Boards 06 and 07: the content is the window less 24 px a side.
    const counts = page.getByRole("list", { name: "Conti di oggi" });
    for (const width of [768, 834]) {
      await page.setViewportSize({ width, height: 1024 });
      await expect.poll(async () => (await box(counts)).width).toBe(width - 48);
      expect((await box(counts)).x).toBe(24);
    }
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(momentLayer(page)).toHaveAttribute("data-momento", "notte");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(picture).toHaveAttribute("viewBox", "0 0 390 300");
  });
});

test.describe("computer: la scena nella fascia", () => {
  test.beforeEach(({}, info) => onlyOn("desktop", info.project.name));

  test("CA-10, CA-11 e CA-20: finestra 400 × 172 da 1280 px e 300 × 156 sotto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await fillDay(casa);
    // Rows enough to scroll 300 px in a window 600 px high.
    for (let hour = 8; hour < 14; hour++) {
      await ev(casa, "Marco", {
        title: `Mattina ${hour}`,
        from: `${hour}:00`,
        to: `${hour}:30`,
      });
    }
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const frame = page.locator(".fascia-oggi__scena");
    await expect(frame.getByTestId("scena")).toBeVisible();
    await expect(frame).toHaveCSS("border-top-left-radius", "20px");
    for (const [width, height, w, h] of [
      [1280, 800, 400, 172],
      [1040, 800, 300, 156],
      [1440, 900, 400, 172],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(async () => Math.abs((await box(frame)).width - w))
        .toBeLessThanOrEqual(1);
      const found = await box(frame);
      expect(Math.abs(found.height - h)).toBeLessThanOrEqual(1);
      const title = await box(h1(page));
      expect(found.x).toBeGreaterThanOrEqual(title.x + title.width);
      // Boards computer/oggi/02, 07, 09: the window starts at y 80 and does
      // not push the columns down.
      expect(Math.abs(found.y - 80)).toBeLessThanOrEqual(1);
      const columns = await box(page.locator(".oggi-pagina__colonne"));
      expect(columns.y).toBeGreaterThanOrEqual(found.y + found.height);
    }
    await expect(page.getByTestId("barra-laterale")).toBeVisible();
    await expect(page.locator(".barra-alto")).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 600 });
    await scrollTo(page, 300);
    await expect(collapsedBar(page)).toBeHidden();
    await expectDecorative(page);
  });
});

/** CA-20: the scene is a decoration and nothing else. */
async function expectDecorative(page: Page) {
  const found = await page.getByTestId("scena").evaluateAll((scenes) =>
    scenes.map((node) => ({
      hidden: node.getAttribute("aria-hidden"),
      text: node.textContent?.trim(),
      extra: node.querySelectorAll(
        "text, image, [href], a, button, input, [tabindex]",
      ).length,
    })),
  );
  expect(found.length).toBeGreaterThan(0);
  for (const item of found) {
    expect(item).toEqual({ hidden: "true", text: "", extra: 0 });
  }
}

test("CA-19: nessun colore scritto a mano in src/components/oggi", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
  const offenders = files("src/components/oggi").filter((file) => {
    const code = readFileSync(file, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    return /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsl\(/.test(code);
  });
  expect(offenders).toEqual([]);
});

test("CA-24: i testi nuovi sono in messages/it.ts", () => {
  const messages = readFileSync("src/components/oggi/messages/it.ts", "utf8");
  for (const text of [
    "Senza rete.",
    "quello che aggiungi parte appena torna.",
    "Aggiorno… Intanto vedi le cose com'erano alle {time}.",
  ]) {
    expect(messages).toContain(text);
  }
  expect(readFileSync("src/components/oggi/OggiPage.tsx", "utf8")).not.toMatch(
    /Senza rete\.|Aggiorno…/,
  );
});
