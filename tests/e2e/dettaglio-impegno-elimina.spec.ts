import {
  buttonOf,
  confirmDialog,
  createEvent,
  expect,
  h1,
  listDays,
  longTitle,
  openDetail,
  test,
  toastOf,
} from "../fixtures/impegni";

// Dettaglio impegno (#19), PR #174, rifatto con la pagina A3 (#536): l'eliminazione
// parte dalla pagina, non più dal modulo, ed è annullabile per 5 secondi.
// I dialoghi, l'annulla e gli errori sono in `impegno-a3.spec.ts` (CA-21 – CA-28).

test.use({ locale: "it-IT", reducedMotion: "reduce" });
test.describe.configure({ timeout: 90_000 });

test.describe("eliminare dalla pagina", () => {
  test("CA-40: una volta tolta sparisce per tutti, anche dalla riga «Occupato» degli altri", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createEvent(bianchi, "Paolo", {
      title: "Turno in ufficio",
      day: "2026-10-06",
      from: "09:00",
      to: "10:00",
      visibility: "busy",
      members: ["Paolo"],
      repeat: { kind: "weekly", weekdays: [2, 4] },
    });
    await openDetail(page, baseURL, bianchi, "Paolo", id, "2026-10-20");
    await expect(h1(page, "Turno in ufficio")).toBeVisible();
    await page.getByRole("button", { name: "Elimina l'impegno" }).click();
    await buttonOf(confirmDialog(page), "Solo martedì 20").click();
    await expect(page).toHaveURL(/\/calendario\?settimana=2026-10-19$/);

    // The request leaves after the 5 seconds of the toast.
    await expect
      .poll(
        async () =>
          (await listDays(bianchi, "Giulia", "2026-10-19", "2026-10-26")).map(
            (row) => row.day,
          ),
        { timeout: 20_000 },
      )
      .toEqual(["2026-10-22"]);
    const asGiulia = await listDays(
      bianchi,
      "Giulia",
      "2026-10-19",
      "2026-10-26",
    );
    expect(asGiulia[0]?.masked).toBe(true);
  });
});

test.describe("il toast con un titolo lungo", () => {
  test("CA-61: un titolo di 100 caratteri sta intero nel toast, va a capo e non ha i puntini", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const title = longTitle();
    const id = await createEvent(bianchi, "Giulia", {
      title,
      day: "2026-10-23",
      from: "09:00",
      to: "15:00",
      members: ["Giulia"],
    });
    await openDetail(page, baseURL, bianchi, "Giulia", id, "2026-10-23");
    await expect(h1(page, title)).toBeVisible();
    await page.getByRole("button", { name: "Elimina l'impegno" }).click();
    await buttonOf(confirmDialog(page), "Elimina").click();

    await expect(page).toHaveURL(/\/calendario\?settimana=2026-10-19$/);
    const toast = toastOf(page, "Eliminato:");
    await expect(toast).toBeVisible();
    // The message is one line of text (the title is not in bold any more).
    await expect(toast).toContainText(title);

    const look = await toast.evaluate((element) => {
      const box = element.getBoundingClientRect();
      let ellipsis = false;
      for (const node of [element, ...element.querySelectorAll("*")]) {
        if (getComputedStyle(node).textOverflow === "ellipsis") ellipsis = true;
      }
      const range = document.createRange();
      range.selectNodeContents(element);
      const tops = new Set(
        [...range.getClientRects()].map((rect) => Math.round(rect.top)),
      );
      return {
        ellipsis,
        left: box.left,
        right: box.right,
        width: window.innerWidth,
        overflows: element.scrollWidth > element.clientWidth + 1,
        lines: tops.size,
      };
    });
    expect(look.ellipsis).toBe(false);
    expect(look.overflows).toBe(false);
    expect(look.left).toBeGreaterThanOrEqual(0);
    expect(look.right).toBeLessThanOrEqual(look.width);
    if (look.width <= 500) expect(look.lines).toBeGreaterThan(1);
  });
});
