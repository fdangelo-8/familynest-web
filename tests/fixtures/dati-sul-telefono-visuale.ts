import type { CDPSession, Page } from "@playwright/test";
import { expect, setClock, type CasaNest } from "./casa";
import { eventDialogOf, NOW, toastOf } from "./aggiungi";
import { save, title } from "./aggiungi-impegno";
import {
  CREATE_EVENT,
  installApp,
  queuedEvent,
  refuse,
  seedDeposit,
  TITLE,
} from "./device-data";

// The states of #691 that can be seen: the sheet «Nuovo impegno» without
// network and the messages of the queue. Shared by the visual and the a11y
// specs; installed app, clock of Tuesday 20 October 2026, 15:52 in Rome.

export const DAY = "2026-10-22";
export const DAY_PATH = `/calendario/giorno?giorno=${DAY}`;
export const SAVED = "Salvato sul telefono: parte appena torna la rete.";
export const FULL = "Troppe cose in attesa: aspetta che torni la rete.";
export const EXPIRED =
  "Un impegno salvato senza rete non è partito: riscrivilo.";
export const LONG_TITLE = "Visita di controllo dal dentista per Tommaso";
export const rejected = (name: string) =>
  `Non riusciamo a salvare «${name}». Riscrivilo da Aggiungi.`;

const fontSessions = new WeakMap<Page, CDPSession>();

/** Browser font size (16 px = 100%, 32 px = 200%); applies to the next navigation. */
export async function setBrowserFontSize(page: Page, px: 16 | 32) {
  let cdp = fontSessions.get(page);
  if (!cdp) {
    cdp = await page.context().newCDPSession(page);
    fontSessions.set(page, cdp);
  }
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: px } });
}

/** Marco, installed app, on the Giorno of Thursday 22 October. */
export async function openDay(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
) {
  await setClock(page, NOW);
  await installApp(page);
  await nest.signIn(page, baseURL, "Marco");
  await page.goto(DAY_PATH);
  await dayIsRead(page);
}

async function dayIsRead(page: Page) {
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
}

/** The visible entry of «Nuovo impegno» of the page: «+» or the top bar. */
export const addLink = (page: Page) =>
  page
    .getByRole("link", { name: /Nuovo impegno/ })
    .filter({ visible: true })
    .first();

/** Opens the sheet from the page, with the keyboard, and writes the title. */
export async function openSheet(page: Page) {
  await expect(async () => {
    await addLink(page).focus();
    await page.keyboard.press("Enter");
    await expect(eventDialogOf(page)).toBeVisible({ timeout: 3_000 });
  }).toPass();
  await expect(
    eventDialogOf(page).getByRole("button", { name: "Marco", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await title(page).fill(TITLE);
}

/** «Nuovo impegno» saved without network: the sheet closes, the toast shows. */
export async function saveOffline(page: Page) {
  await openSheet(page);
  await page.context().setOffline(true);
  await save(page).click();
  await expect(toastOf(page)).toContainText(SAVED);
  await expect(eventDialogOf(page)).toBeHidden();
}

/** 50 entries already waiting: the sheet stays open and says it. */
export async function saveWithFullQueue(page: Page, nest: CasaNest) {
  await openSheet(page);
  await page.context().setOffline(true);
  // Written straight in the database, without network: the sender of the page
  // cannot take them, whenever it looks.
  await seedDeposit(page, {
    queue: Array.from({ length: 50 }, () =>
      queuedEvent({
        householdId: nest.householdId,
        meId: nest.members.Marco!,
        createdAt: NOW,
      }),
    ),
  });
  await save(page).click();
  await expect(eventDialogOf(page).getByText(FULL)).toBeVisible();
}

/**
 * Leaves one entry on the phone and opens the app again: the sender refuses it
 * (`refused`) or finds it older than 7 days (`expired`) and says it.
 */
export async function openWithEntry(
  page: Page,
  nest: CasaNest,
  kind: "refused" | "expired",
  name: string = TITLE,
) {
  const createdAt =
    kind === "expired"
      ? new Date(NOW.getTime() - 8 * 24 * 3600_000)
      : new Date(NOW);
  if (kind === "refused") {
    await page.route(CREATE_EVENT, (route) => refuse(route, 400, "22023"));
  }
  // Seeded from a public page, where nothing sends: the page of the app opened
  // before could otherwise take the entry and say the message to itself.
  await page.goto("/privacy");
  await page.locator("h1").first().waitFor();
  await seedDeposit(page, {
    queue: [
      queuedEvent({
        householdId: nest.householdId,
        meId: nest.members.Marco!,
        createdAt,
        title: name,
      }),
    ],
  });
  await page.goto(DAY_PATH);
  await expect(toastOf(page)).toContainText(
    kind === "expired" ? EXPIRED : rejected(name),
  );
  await dayIsRead(page);
}
