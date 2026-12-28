import { expect, test, type Page } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";
import {
  INVITE_COOKIE_MAX_AGE_SECONDS,
  INVITE_ENDED_PATH,
  expiredInviteCookieOptions,
} from "../../src/lib/invitations";

// Shared pieces for «Invito ricevuto» (A22 #555, shared request #879): tokens,
// measures, roof of the house, buttons on night, «oppure», message, large
// colour choice, centered steps, and the invitation cookie of C1.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PAGE = "/design-system/invito-ricevuto";

async function open(page: Page, reducedMotion: "reduce" | "no-preference") {
  await page.emulateMedia({ colorScheme: "light", reducedMotion });
  await page.goto(PAGE);
  await waitHydrated(page.getByTestId("ds-colori-grandi-gruppo"));
}

async function style(page: Page, testId: string, property: string) {
  return page
    .getByTestId(testId)
    .evaluate(
      (node, prop) => getComputedStyle(node).getPropertyValue(prop),
      property,
    );
}

test.describe("invito: pezzi condivisi (#879)", () => {
  test("CA-4: destinazione e cookie dell'invito scaduto (C1)", () => {
    expect(INVITE_ENDED_PATH).toBe("/accesso/link-scaduto?tipo=invito");
    expect(INVITE_COOKIE_MAX_AGE_SECONDS).toBe(86400);
    expect(expiredInviteCookieOptions("https://example.org")).toEqual({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: true,
      maxAge: 86400,
    });
    expect(expiredInviteCookieOptions("http://localhost:3000").secure).toBe(
      false,
    );
  });

  test("CA-1: token e misure con i valori della specifica, uguali nei due temi", async ({
    page,
  }) => {
    await open(page, "no-preference");
    const read = () =>
      page.evaluate(() => {
        const css = getComputedStyle(document.documentElement);
        return [
          "--color-notte-superficie",
          "--color-notte-filo",
          "--color-notte-bordo",
          "--durata-respiro",
          "--size-avatar-tetto",
          "--size-avatar-anteprima",
          "--size-pallino-colore",
          "--size-tetto-larghezza",
          "--size-tetto-altezza",
        ].map((name) => css.getPropertyValue(name).trim().toLowerCase());
      });
    const expected = [
      "#213d43",
      "#40585e",
      "#a2aeb0",
      "2.4s", // the browser writes 2400ms as seconds
      "84px",
      "96px",
      "56px",
      "242px",
      "195px",
    ];
    expect(await read()).toEqual(expected);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-aspetto", "scuro"),
    );
    expect(await read()).toEqual(expected);
  });

  test("CA-2: tetto della casa, misure e posto vuoto che respira", async ({
    page,
  }) => {
    await open(page, "no-preference");
    const roof = page.getByTestId("ds-tetto-uno");
    await expect(roof).toHaveAttribute("aria-hidden", "true");
    const box = (await roof.boundingBox())!;
    expect(Math.round(box.width)).toBe(242);
    expect(Math.round(box.height)).toBe(195);
    const person = roof.locator(".tetto-casa__persona");
    const seat = roof.locator(".tetto-casa__vuoto");
    const personBox = (await person.boundingBox())!;
    // The first face is tilted by 4 degrees (A21 #554 §8.3): the size is read
    // from the layout, the box of the screen is the one of the turned circle.
    expect(
      await person.evaluate((el: HTMLElement) => [
        el.offsetWidth,
        el.offsetHeight,
      ]),
    ).toEqual([84, 84]);
    await expect(roof.locator(".tetto-casa__adesivo")).toHaveCSS(
      "rotate",
      "-4deg",
    );
    // Centre of the circles at 108 from the top of the arch.
    expect(Math.round(personBox.y + personBox.height / 2 - box.y)).toBe(108);
    await expect(person).toHaveCSS("border-top-width", "3px");
    await expect(seat).toHaveCSS("border-top-style", "dashed");
    await expect(seat).toHaveCSS("animation-name", "respiro-posto");
    await expect(seat).toHaveCSS("animation-duration", "1.2s");
    // Whoever invited is gone: only the empty place, no breathing.
    await expect(
      page.getByTestId("ds-tetto-fermo").locator(".tetto-casa__vuoto"),
    ).toHaveCSS("animation-name", "none");
  });

  test("CA-3: con movimento ridotto il respiro è fermo", async ({ page }) => {
    await open(page, "reduce");
    await expect(
      page.getByTestId("ds-tetto-uno").locator(".tetto-casa__vuoto--respira"),
    ).toHaveCSS("animation-name", "none");
  });

  test("CA-2: pulsanti sopra notte, «oppure» e messaggio", async ({ page }) => {
    await open(page, "no-preference");
    const night = page.getByTestId("ds-notte-attivi");
    const primary = night.getByRole("button", {
      name: "Entra con la mail",
      exact: true,
    });
    await expect(primary).toHaveClass(/btn--su-notte/);
    await expect(primary).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(primary).toHaveCSS("color", "rgb(16, 38, 42)");
    const secondary = night.getByRole("button", {
      name: "Entra con Google",
      exact: true,
    });
    await expect(secondary).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(secondary).toHaveCSS("color", "rgb(255, 255, 255)");
    expect(
      await secondary.evaluate((n) => getComputedStyle(n).boxShadow),
    ).toContain("rgb(162, 174, 176)");
    for (const button of [primary, secondary]) {
      expect(
        Math.round((await button.boundingBox())!.height),
      ).toBeGreaterThanOrEqual(52);
    }
    const oppure = night.locator(".oppure");
    await expect(oppure).toHaveCSS("display", "grid");
    await expect(oppure).toHaveCSS("color", "rgb(213, 222, 220)");
    await expect(oppure).toHaveText("oppure");
    // On paper: ink colours.
    const paper = page.getByTestId("ds-oppure-carta");
    expect(await style(page, "ds-oppure-carta", "color")).not.toBe(
      "rgb(213, 222, 220)",
    );
    await expect(paper).toHaveText("oppure");
    const message = page.getByTestId("ds-messaggio-notte");
    await expect(message).toHaveCSS("background-color", "rgb(33, 61, 67)");
    await expect(message).toHaveCSS("border-top-left-radius", "20px");
    await expect(message.locator("blockquote")).toContainText(
      "Messaggio di Marco:",
    );
    await expect(page.getByTestId("ds-messaggio-carta")).not.toHaveCSS(
      "background-color",
      "rgb(33, 61, 67)",
    );
  });

  test("CA-2: nel tema scuro i pezzi sopra notte restano uguali", async ({
    page,
  }) => {
    await page.emulateMedia({
      colorScheme: "dark",
      reducedMotion: "no-preference",
    });
    await page.goto(PAGE);
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-aspetto", "scuro"),
    );
    await waitHydrated(page.getByTestId("ds-colori-grandi-gruppo"));
    const night = page.getByTestId("ds-notte-attivi");
    const primary = night.getByRole("button", {
      name: "Entra con la mail",
      exact: true,
    });
    await expect(primary).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(primary).toHaveCSS("color", "rgb(16, 38, 42)");
    await expect(page.getByTestId("ds-messaggio-notte")).toHaveCSS(
      "background-color",
      "rgb(33, 61, 67)",
    );
    const box = (await page.getByTestId("ds-tetto-uno").boundingBox())!;
    expect(Math.round(box.width)).toBe(242);
    expect(Math.round(box.height)).toBe(195);
  });

  test("CA-2: scelta colore grande: quattro colonne e pallini da 56", async ({
    page,
  }) => {
    await open(page, "no-preference");
    const group = page.getByTestId("ds-colori-grandi-gruppo");
    await expect(group).toHaveClass(/scelta-colore--grandi/);
    const columns = await group.evaluate(
      (n) => getComputedStyle(n).gridTemplateColumns.split(" ").length,
    );
    expect(columns).toBe(4);
    const dot = group.locator(".scelta-colore__pallino").first();
    const box = (await dot.boundingBox())!;
    expect(Math.round(box.width)).toBe(56);
    expect(Math.round(box.height)).toBe(56);
    await expect(group.getByRole("radio")).toHaveCount(10);
    await expect(
      group.getByRole("radio", { name: "Corallo (già di Marco)" }),
    ).toBeDisabled();
    for (const radio of await group.getByRole("radio").all()) {
      const area = (await radio.boundingBox())!;
      expect(area.width).toBeGreaterThanOrEqual(44);
      expect(area.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("CA-2: tacche centrate, 36 px l'una", async ({ page }, info) => {
    await open(page, "no-preference");
    const steps = page.getByTestId("ds-tacche-centro-esempio");
    const group = steps.getByRole("progressbar", { name: "Passo 1 di 2" });
    const ticks = group.locator(".tacche-passi__tacca");
    await expect(ticks).toHaveCount(2);
    const first = (await ticks.nth(0).boundingBox())!;
    if (info.project.name === "mobile") {
      expect(Math.round(first.width)).toBe(36);
      const groupBox = (await group.boundingBox())!;
      const second = (await ticks.nth(1).boundingBox())!;
      const left = first.x - groupBox.x;
      const right = groupBox.x + groupBox.width - (second.x + second.width);
      expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    } else {
      // From the computer on the ticks fill the group.
      const groupBox = (await group.boundingBox())!;
      expect(first.width).toBeGreaterThan(36);
      expect(first.width).toBeLessThanOrEqual(groupBox.width / 2);
    }
    await expect(ticks.nth(0)).toHaveCSS("background-color", /rgb/);
  });
});
