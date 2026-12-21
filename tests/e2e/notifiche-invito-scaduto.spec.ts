import {
  at,
  expect,
  insertAvviso,
  memberId,
  newRows,
  open,
  openLink,
  removeMember,
  rowOf,
  rows,
  test,
  textOf,
  unreadCount,
} from "../fixtures/notifiche";

// Notifiche (#891, A23): the notice «chiede un link nuovo» of an expired
// invitation. The database writes it when the invited adult asks for a new link
// from the page «Questo invito non vale più» (#869); here the row is inserted
// the way the database does, and the page and the bell are checked.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const WHEN = at(0, "09:00");
const SENTENCE = "Laura chiede un link nuovo: il suo invito è scaduto.";

test.describe("invito scaduto", () => {
  test("CA-1: la notifica ha il nome della persona invitata e «Manda di nuovo» porta alla sua scheda", async ({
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
      WHEN,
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
    await expect(textOf(row)).toHaveText(`Nuova. ${SENTENCE}`);
    await expect(textOf(row).locator("b")).toHaveText("Laura");

    const resend = row.getByRole("link", {
      name: "Manda di nuovo",
      exact: true,
    });
    await expect(resend).toHaveAttribute(
      "href",
      `/membri/${memberId(invited, "Laura")}`,
    );
    await expect(openLink(row)).toHaveCount(0);
    await expect(row.getByRole("button")).toHaveCount(0);

    await resend.click();
    await expect(page).toHaveURL(
      new RegExp(`/membri/${memberId(invited, "Laura")}$`),
    );
    await expect(
      page.getByRole("button", { name: /^Manda (di nuovo )?l'invito/ }),
    ).toBeVisible();

    // Opening the page read it, like the other kinds.
    await expect.poll(() => unreadCount(invited, "Giulia")).toBe(0);
  });

  test("CA-1: una sola notifica per persona invitata, con il suo nome", async ({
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
      WHEN,
    );
    await insertAvviso(
      invited,
      { kind: "member_joined", recipient: "Giulia", actor: "Paolo" },
      at(0, "08:00"),
    );
    await open(page, baseURL, invited, "Giulia", { pause: false });

    await expect(rows(page)).toHaveCount(2);
    await expect(rowOf(page, "chiede un link nuovo")).toHaveCount(1);
    await expect(rowOf(page, "Paolo ha accettato")).toHaveCount(1);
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
      WHEN,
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
      WHEN,
    );
    await open(page, baseURL, invited, "Paolo", { pause: false });

    await expect(rows(page)).toHaveCount(0);
    await expect.poll(() => unreadCount(invited, "Paolo")).toBe(0);
  });
});
