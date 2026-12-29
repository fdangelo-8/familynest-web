import { expect, test, type Page } from "@playwright/test";

/**
 * `useRowPresence` and the fade of `CheckRow` (#1033), on the public gallery
 * (`?righe-presenza=1`). The fade out is slowed down, so the order of the rows
 * can be read while they leave.
 */

async function open(page: Page) {
  await page.goto("/design-system?righe-presenza=1");
  const section = page.locator("#righe-presenza");
  const rows = section.getByTestId("ds-riga-presenza");
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
  const slow = () =>
    page.addStyleTag({
      content:
        ".riga-lista.riga-lista--esce { animation-duration: 60s !important; }",
    });
  const press = (name: string) =>
    section.getByRole("button", { name, exact: true }).click();
  const leaving = section.locator(".riga-lista--esce");
  return { section, rows, slow, press, leaving };
}

test("two removals in a row keep every leaving row in its place", async ({
  page,
}) => {
  const { rows, slow, press, leaving } = await open(page);
  await slow();
  await press("Togli Pane");
  await press("Togli Uova");
  await expect(leaving).toHaveText(["Pane", "Uova"]);
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
});

test("a row entering at the top does not move the leaving one", async ({
  page,
}) => {
  const { rows, slow, press, leaving } = await open(page);
  await slow();
  await press("Nuova in cima, via l’ultima");
  await expect(leaving).toHaveText(["Uova"]);
  await expect(rows).toHaveText(["Burro", "Latte", "Pane", "Mele", "Uova"]);
});

test("a removed row leaves at the end of the fade and can come back", async ({
  page,
}) => {
  const { section, rows, press } = await open(page);
  await press("Togli Pane");
  await expect(rows).toHaveText(["Latte", "Mele", "Uova"]);
  await press("Annulla");
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
  await expect(section.locator(".riga-lista--torna")).toHaveCount(0);
});

test("«Annulla» during the fade keeps the row", async ({ page }) => {
  const { rows, slow, press, leaving } = await open(page);
  await slow();
  await press("Togli Pane");
  await expect(leaving).toHaveCount(1);
  await press("Annulla");
  await expect(leaving).toHaveCount(0);
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
});

test("a cancelled fade still removes the row", async ({ page }) => {
  const { section, rows, slow, press, leaving } = await open(page);
  await slow();
  await press("Togli Pane");
  await expect(leaving).toHaveCount(1);
  // By tag: a hidden list has no role to be found by.
  const list = section.locator("ul");
  await list.evaluate((node) => (node.style.display = "none"));
  await expect(leaving).toHaveCount(0);
  await list.evaluate((node) => (node.style.display = ""));
  await expect(rows).toHaveText(["Latte", "Mele", "Uova"]);
});

test("in a sheet the focus starts on the chosen answer", async ({ page }) => {
  const { press } = await open(page);
  await press("Apri la scelta");
  await expect(
    page.getByRole("radio", { name: "Svuota tutta la lista", exact: true }),
  ).toBeFocused();
});

test("the focus follows the choice when the sheet is opened again", async ({
  page,
}) => {
  const { press } = await open(page);
  await press("Apri la scelta");
  const other = page.getByRole("radio", {
    name: "Togli le cose prese",
    exact: true,
  });
  await other.click();
  await expect(other).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await press("Apri la scelta");
  await expect(other).toBeFocused();
});

/** Records every fade of a row as it starts: name, duration, what moves. */
async function recordFades(page: Page) {
  await page.evaluate(() => {
    const store = window as unknown as { __fades: string[] };
    store.__fades = [];
    document.addEventListener("animationstart", (event) => {
      const row = event.target as HTMLElement;
      if (!row.matches("li.riga-lista")) return;
      const moved = row.getAnimations().flatMap((animation) =>
        (animation.effect as KeyframeEffect)
          .getKeyframes()
          .flatMap((frame) => Object.keys(frame))
          .filter(
            (key) =>
              !["offset", "computedOffset", "easing", "composite"].includes(
                key,
              ),
          ),
      );
      store.__fades.push(
        [
          event.animationName,
          getComputedStyle(row).animationDuration,
          [...new Set(moved)].join(","),
        ].join(" "),
      );
    });
  });
  return () =>
    page.evaluate(() => (window as unknown as { __fades: string[] }).__fades);
}

for (const motion of [
  { preference: "no-preference", duration: "0.2s" },
  // Decision of 13/11 and spec 540 §2: a short fade stays, it is not switched
  // off by the global rule of reduced motion.
  { preference: "reduce", duration: "0.15s" },
] as const) {
  test(`motion «${motion.preference}»: the row leaves and returns with a fade of ${motion.duration}, opacity only`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion.preference });
    const { rows, press } = await open(page);
    const fades = await recordFades(page);
    await press("Togli Pane");
    await expect(rows).toHaveText(["Latte", "Mele", "Uova"]);
    await press("Annulla");
    await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
    await expect
      .poll(fades)
      .toEqual([
        `sparisce ${motion.duration} opacity`,
        `appare ${motion.duration} opacity`,
      ]);
  });
}

test("only the removed row is inert, only the returned one fades in", async ({
  page,
}) => {
  const { section, rows, slow, press, leaving } = await open(page);
  const entering = section.locator(".riga-lista--torna");
  // Rows present from the start do not move.
  await expect(leaving).toHaveCount(0);
  await expect(entering).toHaveCount(0);
  await slow();
  await press("Togli Pane");
  await expect(leaving).toHaveAttribute("inert", "");
  await expect(section.locator("li[inert]")).toHaveCount(1);
  await page.addStyleTag({
    content:
      ".riga-lista.riga-lista--torna { animation-duration: 60s !important; }",
  });
  await press("Annulla");
  await expect(entering).toHaveText(["Pane"]);
  await expect(section.locator("li[inert]")).toHaveCount(0);
  // A new row is not a returned one.
  await press("Nuova in cima, via l’ultima");
  await expect(rows).toHaveText(["Burro", "Latte", "Pane", "Mele", "Uova"]);
  await expect(entering).toHaveText(["Pane"]);
});

test("ticking a row is not a removal: nothing fades", async ({ page }) => {
  const { section, press } = await open(page);
  const fades = await recordFades(page);
  const tick = section.getByRole("checkbox", {
    name: "Segna come preso: Latte",
    exact: true,
  });
  await tick.click();
  await expect(tick).toBeChecked();
  await expect(section.locator(".riga-lista--esce")).toHaveCount(0);
  await expect(section.locator(".riga-lista--torna")).toHaveCount(0);
  // The first fade recorded is the one of a real removal, not of the tick.
  await press("Togli Uova");
  await expect.poll(fades).toEqual(["sparisce 0.2s opacity"]);
});

test("emptying the list: the rows fade together, then none is left", async ({
  page,
}) => {
  const { section, rows, slow, press, leaving } = await open(page);
  for (const name of ["Latte", "Mele", "Uova"]) {
    const tick = section.getByRole("checkbox", {
      name: `Segna come preso: ${name}`,
      exact: true,
    });
    await tick.click();
    await expect(tick).toBeChecked();
  }
  await slow();
  await press("Togli le cose prese");
  // The empty state is decided on the drawn rows: still four while they fade.
  await expect(leaving).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
  await expect(rows).toHaveCount(4);
  // End the slowed fades: `finish()` fires `animationend` like a real end.
  await leaving.evaluateAll((nodes) =>
    nodes.forEach((node) => node.getAnimations().forEach((a) => a.finish())),
  );
  await expect(rows).toHaveCount(0);
  await press("Annulla");
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
});

// ------------------------------------------- initialFocus, cases not in a page

// Rendered on the server: the sheet takes the element with `data-autofocus`
// and falls back to its first control when there is none.
async function choiceButtons(props: {
  value: string | null;
  initialFocus?: boolean;
  disabled?: boolean;
  disabledAnswers?: string[];
}) {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ChoiceGroup } =
    await import("../../src/components/ui/ChoiceGroup/ChoiceGroup");
  const { disabledAnswers = [], ...rest } = props;
  const html = renderToStaticMarkup(
    createElement(ChoiceGroup, {
      label: "Cosa vuoi togliere?",
      onChange: () => {},
      options: ["a", "b", "c"].map((value) => ({
        value,
        title: value,
        disabled: disabledAnswers.includes(value),
      })),
      ...rest,
    }),
  );
  const buttons = html.match(/<button[^>]*>/g) ?? [];
  return {
    count: buttons.length,
    marked: buttons.flatMap((button, index) =>
      button.includes("data-autofocus") ? [index] : [],
    ),
  };
}

test("initialFocus marks one answer only, the one the focus can take", async () => {
  const marked = async (props: Parameters<typeof choiceButtons>[0]) => {
    const result = await choiceButtons(props);
    expect(result.count).toBe(3);
    return result.marked;
  };
  expect(await marked({ value: "b", initialFocus: true })).toEqual([1]);
  // Nothing chosen: the first that can be chosen.
  expect(
    await marked({
      value: null,
      initialFocus: true,
      disabledAnswers: ["a"],
    }),
  ).toEqual([1]);
  // The chosen answer keeps it even if it cannot be chosen now (540 §4).
  expect(
    await marked({
      value: "c",
      initialFocus: true,
      disabledAnswers: ["c"],
    }),
  ).toEqual([2]);
  // A whole disabled group cannot take the focus: the sheet keeps its default.
  expect(
    await marked({ value: "b", initialFocus: true, disabled: true }),
  ).toEqual([]);
  // Without the prop nothing changes for the other sheets.
  expect(await marked({ value: "b" })).toEqual([]);
});

// ----------------------------------------------------------- notices (.avviso)

test("notices: text and action 14/20, action touch area 44, bordered corners 12", async ({
  page,
}) => {
  await page.goto("/design-system");
  const error = page.getByTestId("avviso-errore");
  await expect(error).toBeVisible();
  const retry = error.getByRole("button", { name: "Riprova" });
  for (const notice of [error, retry]) {
    await expect(notice).toHaveCSS("font-size", "14px");
    await expect(notice).toHaveCSS("line-height", "20px");
  }
  // The link is 20 high in the sentence (#1082): the 44 px are on its ::before,
  // which a bounding box does not count, so hit 21 px above and below.
  const hits = await retry.evaluate((link) => {
    link.scrollIntoView({ block: "center" });
    const box = link.getBoundingClientRect();
    return [-21, 21].map((offset) =>
      link.contains(
        document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2 + offset,
        ),
      ),
    );
  });
  expect(hits).toEqual([true, true]);
  await expect(error).toHaveCSS("border-radius", "12px");

  const bordered = page.getByTestId("ds-prova").locator(".avviso--bordato");
  await expect(bordered).toHaveCSS("border-radius", "12px");
  await expect(bordered).toHaveCSS("font-size", "14px");
  await expect(bordered).toHaveCSS("line-height", "20px");
});
