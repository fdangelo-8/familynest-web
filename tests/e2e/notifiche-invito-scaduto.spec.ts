import {
  at,
  expect,
  insertAvviso,
  memberId,
  newRows,
  open,
  removeMember,
  rowOf,
  rows,
  summaryRows,
  test,
  textOf,
  unreadCount,
} from "../fixtures/notifiche";

// Notifiche (#891, A23; redrawn by #543): the notice «chiede un link nuovo» of
// an expired invitation. The database writes it when the invited adult asks for
// a new link from the page «Questo invito non vale più» (#869); here the row is
// inserted the way the database does, and the page and the bell are checked.
// The day it arrives it is a line of the summary, then a row of «In casa»: both
// lead to the page of the invited adult, where the invitation is sent again.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const YESTERDAY = at(-1, "09:00");
const SENTENCE = "Laura chiede un link nuovo: il suo invito è scaduto.";

test.describe("invito scaduto", () => {
  test("CA-1: la riga ha il nome della persona invitata e porta alla sua scheda", async ({
    page,
    baseURL,
    invited,
  }) => {
    await insertAvviso(
      invited,
      {
        kind: "invitation_link_requested",
        recipient: "Giulia",
        actor: "Laura",
      },
      YESTERDAY,
    );

    // The bell counts it before the page is opened.
    await open(page, baseURL, invited, "Giulia", {
      path: "/oggi",
      pause: false,
    });
    await expect(
      page.getByRole("link", { name: "Notifiche, 1 nuova" }),
    ).toBeVisible();
    await page.goto("/notifiche");

    await expect(rows(page)).toHaveCount(1);
    await expect(newRows(page)).toHaveCount(1);
    const row = rowOf(page, "chiede un link nuovo");
    await expect(textOf(row)).toHaveText(`Da leggere. ${SENTENCE}`);
    await expect(textOf(row).locator("b")).toHaveText("Laura");
    await expect(row.getByRole("button")).toHaveCount(0);

    const link = row.getByRole("link");
    await expect(link).toHaveAttribute(
      "href",
      `/membri/${memberId(invited, "Laura")}`,
    );
    await link.click();
    await expect(page).toHaveURL(
      new RegExp(`/membri/${memberId(invited, "Laura")}$`),
    );
    await expect(
      page.getByRole("button", { name: /^Manda (di nuovo )?l'invito/ }),
    ).toBeVisible();

    // Opening the page read it, like the other kinds.
    await expect.poll(() => unreadCount(invited, "Giulia")).toBe(0);
  });

  test("CA-1: il giorno stesso è una riga del riepilogo, con lo stesso link", async ({
    page,
    baseURL,
    invited,
  }) => {
    await insertAvviso(
      invited,
      {
        kind: "invitation_link_requested",
        recipient: "Giulia",
        actor: "Laura",
      },
      at(0, "09:00"),
    );
    await insertAvviso(
      invited,
      { kind: "member_joined", recipient: "Giulia", actor: "Paolo" },
      at(0, "08:00"),
    );
    await open(page, baseURL, invited, "Giulia", { pause: false });

    await expect(rows(page)).toHaveCount(0);
    await expect(summaryRows(page)).toHaveCount(2);
    await expect(
      page.getByRole("link", { name: SENTENCE, exact: true }),
    ).toHaveAttribute("href", `/membri/${memberId(invited, "Laura")}`);
    await expect(
      summaryRows(page).filter({ hasText: "Paolo ha accettato" }),
    ).toHaveCount(1);
  });

  test("CA-1: se la persona invitata non è più nel Nest la notifica non c'è", async ({
    page,
    baseURL,
    invited,
  }) => {
    await insertAvviso(
      invited,
      {
        kind: "invitation_link_requested",
        recipient: "Giulia",
        actor: "Laura",
      },
      YESTERDAY,
    );
    await removeMember(invited, "Laura");
    await open(page, baseURL, invited, "Giulia", { pause: false });

    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByText("chiede un link nuovo")).toHaveCount(0);
  });

  test("CA-1: l'altro adulto del Nest non la riceve", async ({
    page,
    baseURL,
    invited,
  }) => {
    await insertAvviso(
      invited,
      {
        kind: "invitation_link_requested",
        recipient: "Giulia",
        actor: "Laura",
      },
      YESTERDAY,
    );
    await open(page, baseURL, invited, "Paolo", { pause: false });

    await expect(rows(page)).toHaveCount(0);
    await expect.poll(() => unreadCount(invited, "Paolo")).toBe(0);
  });
});
