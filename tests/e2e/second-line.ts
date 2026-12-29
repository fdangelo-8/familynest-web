import type { Locator, Page } from "@playwright/test";
import { expect } from "../fixtures/casa";

// The second line of an event row (#1217): «In attesa di connessione» has the
// same «nota» style as the second line of a saved event. Not a spec: shared by
// oggi-in-attesa-1204 and calendario-in-attesa.

export type SecondLineStyle = {
  fontSize: string;
  lineHeight: string;
  fontWeight: string;
  color: string;
};

export const secondLineStyle = (line: Locator): Promise<SecondLineStyle> =>
  line.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      fontWeight: style.fontWeight,
      color: style.color,
    };
  });

/** `--color-inchiostro-2` of the theme on screen, as the browser computes it. */
export const secondInk = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-inchiostro-2)";
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });

/** Both lines compute to 13px / 18px, 400, `--color-inchiostro-2`. */
export async function expectNoteStyle(
  page: Page,
  waiting: Locator,
  saved: Locator,
) {
  const expected: SecondLineStyle = {
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: "400",
    color: await secondInk(page),
  };
  // `poll`: the colours change in a short transition with the theme.
  await expect.poll(() => secondLineStyle(saved)).toEqual(expected);
  await expect.poll(() => secondLineStyle(waiting)).toEqual(expected);
}
