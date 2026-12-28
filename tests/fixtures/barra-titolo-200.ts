import { expect, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "./animations";
import { setClock } from "./casa";
import { createList, IDEAS, insertIdea, listPath, T_I1 } from "./desideri";
import type { FigliCtx } from "./figlio";

// #1099: the computer bar with text at 200%. Shared by the visual and a11y
// specs: the list of Mia (title «Liste dei desideri») and one idea in the
// panel. 200% is set like in the other tests: CDP Page.setFontSizes (standard
// 32) BEFORE the navigation, with the session kept attached.

export const BAR_WIDTHS = [960, 1024, 1280] as const;
export const BAR_TITLE = "Liste dei desideri";

export type BarPage = "liste" | "lista" | "idea";

export async function openAt200(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
  which: BarPage,
  width: (typeof BAR_WIDTHS)[number],
) {
  // Christmas is the occasion the list opens on at the pinned date
  const listId = await createList(ctx, ctx.mia);
  const ideaId = await insertIdea(ctx, listId, {
    ...IDEAS.I1,
    occasion: "christmas",
  });
  await setClock(page, new Date("2026-11-18T10:00:00Z"));
  await ctx.nest.signIn(page, baseURL, "Ugo");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await page.setViewportSize({ width, height: 800 });
  const path = {
    liste: "/liste-desideri",
    lista: listPath(ctx.mia),
    idea: `${listPath(ctx.mia)}/${ideaId}`,
  }[which];
  await page.goto(path);

  const bar = page.getByTestId("barra-alto");
  await expect(bar).toBeVisible();
  await expect(bar.getByText(BAR_TITLE, { exact: true })).toBeVisible();
  if (which === "idea") {
    await expect(
      page.locator(".pannello").getByRole("heading", { name: T_I1 }),
    ).toBeVisible();
  } else {
    await expect(page.getByText(T_I1).first()).toBeVisible();
  }
  // The actions of the page arrive with its data: from 1024 px «Condividi la
  // lista» is written in the bar, below it the narrow action takes its place.
  if (width >= 1024) {
    await expect(
      bar.getByRole("button", { name: "Condividi la lista", exact: true }),
    ).toBeVisible();
  } else {
    await expect(
      bar.locator(".barra-alto__azione-stretta :is(a, button)").first(),
    ).toBeVisible();
  }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("load");
  await waitForAnimationsToEnd(page);
  await page.mouse.move(0, 0);
  return bar;
}
