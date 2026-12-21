import type { Page } from "@playwright/test";
import {
  buttonOf,
  confirmDialog,
  detailPath,
  expect,
  instant,
  test,
  toastOf,
  type CasaNest,
} from "../fixtures/impegni";
import { addDays, dayNumber, romeDay, weekdayName } from "../fixtures/casa";
import { weekLinks } from "../fixtures/percorso-impegni";

// Impegno (A3), #830 punto 6: the confirmation of the delete. Recurring event
// on the phone: bottom sheet (`cb1-03`) with the focus on «Annulla», closed by
// «Annulla», the X, Esc and the veil. Single event: the centered dialog
// (`k3-03`) on every shape. Computer: the dialog. The «Eliminato» message with
// «Annulla» follows. The lock while an action runs is not reachable from this
// page (its actions are synchronous): it is tested on the async dialog of
// `dettaglio-impegno-base-componenti.spec.ts`.

test.use({ locale: "it-IT", reducedMotion: "reduce" });
test.describe.configure({ timeout: 120_000 });

const NUOTO = "Nuoto Leo";
const FIRST = addDays(romeDay(), 7);
const SECOND = addDays(FIRST, 7);
const UNTIL = addDays(FIRST, 70);

const isPhoneShape = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

const isoWeekday = (day: string) => {
  const index = new Date(`${day}T12:00:00Z`).getUTCDay();
  return index === 0 ? 7 : index;
};

/** The weekly nuoto of Leo (`recurring`) or a single dinner, by Giulia's session. */
async function createEvent(
  nest: CasaNest,
  recurring: boolean,
): Promise<string> {
  const user = nest.users["Giulia"];
  const leo = nest.members["Leo"];
  const paolo = nest.members["Paolo"];
  const giulia = nest.members["Giulia"];
  if (!user || !leo || !paolo || !giulia) throw new Error("Nest di prova");
  const { data, error } = await user.client.rpc("create_event", {
    p_title: recurring ? NUOTO : "Cena",
    p_starts_at: instant(FIRST, "17:00").toISOString(),
    p_ends_at: instant(FIRST, "18:30").toISOString(),
    p_visibility: "household",
    p_member_ids: recurring ? [leo] : [giulia, paolo],
    ...(recurring
      ? {
          p_escort_member_id: paolo,
          p_pickup_member_id: giulia,
          p_recurrence: "weekly",
          p_recurrence_weekdays: [isoWeekday(FIRST)],
          p_recurrence_until: UNTIL,
        }
      : {}),
  });
  if (error || typeof data !== "string") {
    throw new Error(`Impegno di prova non creato (${error?.code ?? "?"})`);
  }
  return data;
}

async function stillThere(nest: CasaNest, id: string, day: string) {
  const user = nest.users["Giulia"];
  if (!user) throw new Error("Nest di prova");
  const { data, error } = await user.client.rpc("get_event_occurrence", {
    p_event_id: id,
    p_day: day,
  });
  if (error) return 0;
  return Array.isArray(data) ? data.length : data ? 1 : 0;
}

async function openRecurring(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
) {
  const id = await createEvent(nest, true);
  await nest.signIn(page, baseURL, "Giulia");
  await page.goto(detailPath(id, SECOND));
  const remove = page.getByRole("button", {
    name: "Elimina l'impegno",
    exact: true,
  });
  await remove.click();
  return { id, remove, dialog: confirmDialog(page) };
}

test.describe("conferma di eliminazione (#830)", () => {
  test("#830-6: impegno che si ripete, foglio dal basso su telefono e dialogo su computer, fuoco su «Annulla»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const { dialog } = await openRecurring(page, baseURL, bianchi);
    await expect(dialog).toBeVisible();
    await expect(buttonOf(dialog, "Annulla")).toBeFocused();
    const close = dialog.getByRole("button", { name: "Chiudi", exact: true });
    if (isPhoneShape(page)) {
      await expect(dialog).toHaveClass(/\bfoglio\b/);
      await expect(close).toBeVisible();
      const box = await dialog.boundingBox();
      const height = page.viewportSize()?.height ?? 0;
      // A bottom sheet: it touches the bottom edge of the screen.
      expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(height);
    } else {
      await expect(dialog).toHaveClass(/\bdialogo\b/);
      await expect(close).toHaveCount(0);
    }
  });

  test("#830-6: «Annulla», Esc, la X e il velo chiudono senza eliminare e il fuoco torna su «Elimina l'impegno»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const { id, remove, dialog } = await openRecurring(page, baseURL, bianchi);
    const closers: (() => Promise<void>)[] = [
      () => buttonOf(dialog, "Annulla").click(),
      () => page.keyboard.press("Escape"),
      ...(isPhoneShape(page)
        ? [
            () =>
              dialog
                .getByRole("button", { name: "Chiudi", exact: true })
                .click(),
          ]
        : []),
      // The veil covers the screen outside the sheet or the dialog: top-left.
      () => page.getByTestId("velo").click({ position: { x: 5, y: 5 } }),
    ];
    for (const [index, close] of closers.entries()) {
      if (index > 0) await remove.click();
      await expect(dialog).toBeVisible();
      await close();
      await expect(dialog).toBeHidden();
      await expect(remove).toBeFocused();
    }
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
  });

  test("#830-6: un impegno singolo resta il dialogo con «Elimina» e «Annulla», senza X, anche su telefono", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createEvent(bianchi, false);
    await bianchi.signIn(page, baseURL, "Giulia");
    await page.goto(detailPath(id, FIRST));
    await page
      .getByRole("button", { name: "Elimina l'impegno", exact: true })
      .click();
    const dialog = confirmDialog(page);
    await expect(dialog).toHaveClass(/\bdialogo\b/);
    await expect(dialog).not.toHaveClass(/\bfoglio\b/);
    await expect(dialog.getByRole("button")).toHaveText(["Elimina", "Annulla"]);
    await expect(
      dialog.getByRole("button", { name: "Chiudi", exact: true }),
    ).toHaveCount(0);
    await expect(buttonOf(dialog, "Annulla")).toBeFocused();
  });

  test("#830-6: «Solo …» dal foglio mostra «Eliminato …» e «Annulla» riporta l'impegno", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const { id, dialog } = await openRecurring(page, baseURL, bianchi);
    await buttonOf(
      dialog,
      `Solo ${weekdayName(SECOND)} ${dayNumber(SECOND)}`,
    ).click();
    await expect(page).toHaveURL(/\/calendario\?settimana=/);
    // The button of the sheet sat where the message appears: the pointer
    // over the message would stop its count.
    await page.mouse.move(0, 0);
    const toast = toastOf(page, /^Eliminato .*Nuoto Leo\./);
    await expect(toast).toBeVisible();
    await toast.getByRole("button", { name: "Annulla" }).click();
    await expect(toast).toBeHidden();
    await expect(weekLinks(page, NUOTO)).toHaveCount(1);
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
  });
});
