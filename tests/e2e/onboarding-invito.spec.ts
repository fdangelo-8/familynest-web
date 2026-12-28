import { expect, test, type Page } from "@playwright/test";
import {
  readClipboard,
  removeShare,
  shareCalls,
  stubShare,
} from "../fixtures/invito";
import {
  admin,
  button,
  invitations,
  isMobile,
  LAURA,
  openStep,
  signIn,
  text,
  visible,
  withCreator,
  type Creator,
  type MemberRow,
} from "../fixtures/primo-avvio";

// First start, step 4 «Invita <nome>» (A21 #554 CA-15..CA-22, CA-37, CA-38;
// still valid criteria of #14). The invitation is born only on «Condividi» or
// «Copia il link».

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  permissions: ["clipboard-read", "clipboard-write"],
});

const PATH = "/onboarding/invito";
const TITLE = "Invita Laura";
const MESSAGE =
  "Ho messo qui il calendario e la spesa di casa. Entra anche tu:";

async function open(page: Page, { user }: Creator, baseURL?: string) {
  await signIn(page, user, baseURL);
  await openStep(page, PATH, TITLE);
}

const sheet = (page: Page) =>
  page.getByRole("dialog", { name: "Manda il link a Laura" });
const send = (page: Page) => button(page, "Manda il link a Laura");
const message = (page: Page) =>
  sheet(page).getByRole("textbox", { name: "Il tuo messaggio" });
const copy = (page: Page) =>
  sheet(page).getByRole("button", { name: "Copia il link" });
const shareIt = (page: Page) =>
  sheet(page).getByRole("button", { name: "Condividi" });
const toast = (page: Page) =>
  page.getByText("Link copiato. Mandalo a Laura dove preferisci.");

const couple = (body: (creator: Creator) => Promise<void>) =>
  withCreator("couple", [LAURA], body);

test("CA-15, CA-16, CA-20: pagina senza codice né invito; il foglio; «Lo faccio dopo»", async ({
  page,
  baseURL,
}) => {
  await couple(async (creator) => {
    const laura = creator.members["Laura"]!;
    await open(page, creator, baseURL);
    await expect(page).toHaveTitle(`FamilyNest · ${TITLE}`);
    await expect(text(page, "Ultimo passo")).toBeVisible();
    await expect(
      text(page, "Appena entra, Laura vede il calendario e la spesa di casa."),
    ).toBeVisible();
    await expect(text(page, "Il link vale 7 giorni.")).toBeVisible();
    await expect(send(page)).toBeVisible();
    await expect(button(page, "Lo faccio dopo")).toBeVisible();
    await expect(page.getByRole("main").getByRole("img")).toHaveCount(0);

    await send(page).click();
    await expect(sheet(page)).toBeVisible();
    await expect(message(page)).toHaveValue(MESSAGE);
    await expect(message(page)).toBeFocused();
    await expect(sheet(page).getByText("link dell'invito")).toBeVisible();
    await expect(copy(page)).toBeVisible();
    await expect(shareIt(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(send(page)).toBeFocused();
    expect(await invitations(laura)).toHaveLength(0);

    await button(page, "Lo faccio dopo").click();
    await expect(page).toHaveURL(/\/onboarding\/pronto$/);
    expect(await invitations(laura)).toHaveLength(0);
  });
});

test("CA-17, CA-18, CA-38: «Copia il link» copia solo il link di un unico invito", async ({
  page,
  baseURL,
}) => {
  await couple(async (creator) => {
    const laura = creator.members["Laura"]!;
    const seen: string[] = [];
    page.on("console", (entry) => seen.push(entry.text()));
    page.on("request", (request) => seen.push(request.url()));
    await open(page, creator, baseURL);
    await send(page).click();
    await copy(page).click();
    await expect(toast(page)).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    const [invite] = await invitations(laura);
    const link = `${new URL(page.url()).origin}/invito/${invite!.token}`;
    expect(await readClipboard(page)).toBe(link);
    await expect(button(page, "Continua")).toBeFocused();

    await button(page, "Manda di nuovo il link").click();
    await copy(page).click();
    await expect(sheet(page)).toHaveCount(0);
    const after = await invitations(laura);
    expect(after).toHaveLength(1);
    expect(after[0]!.token).toBe(invite!.token);
    expect(after[0]!.status).toBe("pending");

    const storage = await page.evaluate(() => JSON.stringify(localStorage));
    const everything = [...seen, page.url(), storage].join("\n");
    expect(everything).not.toContain(invite!.token);
    expect(everything).not.toContain(MESSAGE);
    await button(page, "Continua").click();
    await expect(page).toHaveURL(/\/onboarding\/pronto$/);
  });
});

test("CA-19, CA-22: «Condividi» manda messaggio e link; 280 caratteri al massimo; il messaggio non si salva", async ({
  page,
  baseURL,
}) => {
  await stubShare(page);
  await couple(async (creator) => {
    const laura = creator.members["Laura"]!;
    await open(page, creator, baseURL);
    await send(page).click();
    await message(page).fill("x".repeat(281));
    expect(await message(page).inputValue()).toHaveLength(280);
    await expect(
      sheet(page).getByText("Hai scritto il massimo: 280 caratteri."),
    ).toBeVisible();
    await message(page).fill("Ciao!");
    await shareIt(page).click();
    await expect(sheet(page)).toHaveCount(0);
    const [invite] = await invitations(laura);
    const link = `${new URL(page.url()).origin}/invito/${invite!.token}`;
    expect(await shareCalls(page)).toEqual([{ text: `Ciao! ${link}` }]);
    expect(invite!.message).toBeNull();
    await expect(button(page, "Continua")).toBeVisible();
  });
});

test("#14 CA-8: chiudere il foglio di sistema non dà errori e la pagina passa a «Continua»", async ({
  page,
  baseURL,
}) => {
  await stubShare(page, "AbortError");
  await couple(async (creator) => {
    await open(page, creator, baseURL);
    await send(page).click();
    await shareIt(page).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(
      0,
    );
    await expect(button(page, "Continua")).toBeVisible();
  });
});

test("#14 CA-9: senza foglio di sistema «Condividi» copia il link", async ({
  page,
  baseURL,
}) => {
  await removeShare(page);
  await couple(async (creator) => {
    await open(page, creator, baseURL);
    await send(page).click();
    await shareIt(page).click();
    await expect(toast(page)).toBeVisible();
    expect(await readClipboard(page)).toContain("/invito/");
  });
});

test("CA-21: se l'invito non si prepara il foglio resta aperto, lo dice e gli appunti non cambiano", async ({
  page,
  baseURL,
}) => {
  await couple(async (creator) => {
    await open(page, creator, baseURL);
    await page.evaluate(() => navigator.clipboard.writeText("prima"));
    await send(page).click();
    // The person is gone in the meantime: the server cannot create the invite.
    const gone = await admin()
      .from("household_members")
      .delete()
      .eq("id", creator.members["Laura"]!);
    if (gone.error) throw new Error("Membro di prova non tolto");
    await copy(page).click();
    const alert = sheet(page).getByRole("alert");
    await expect(alert).toHaveText(
      "Non riusciamo a preparare l'invito per Laura per un problema nostro. Riprova tra qualche minuto.",
    );
    await expect(alert).toBeFocused();
    await expect(sheet(page)).toBeVisible();
    expect(await readClipboard(page)).toBe("prima");
  });
});

test("#14 CA-15: con due adulti si invitano uno alla volta", async ({
  page,
  baseURL,
}) => {
  const second: MemberRow = { name: "Carla", kind: "adult", color: "salvia" };
  await withCreator("roommates", [LAURA, second], async (creator) => {
    await open(page, creator, baseURL);
    await button(page, "Lo faccio dopo").click();
    await expect(page).toHaveURL(/\?persona=2$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Invita Carla",
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await button(page, "Lo faccio dopo").click();
    await expect(page).toHaveURL(/\/onboarding\/pronto$/);
  });
});

test("#14 CA-18: senza adulti da invitare si va a Pronto", async ({
  page,
  baseURL,
}) => {
  await withCreator("single", [], async (creator) => {
    await signIn(page, creator.user, baseURL);
    await page.goto(PATH);
    await expect(page).toHaveURL(/\/onboarding\/pronto$/);
  });
});

test("CA-37: chi crea un altro Nest non può creare inviti per un adulto di questo", async () => {
  await couple(async (mine) => {
    await withCreator("couple", [], async (other) => {
      const { error } = await other.user.client.rpc("renew_invitation", {
        p_member_id: mine.members["Laura"]!,
      });
      expect(error?.code).toBe("42501");
      expect(await invitations(mine.members["Laura"]!)).toHaveLength(0);
    });
  });
});

test("CA-39: al computer niente campo mail, «Copia il link» nella pagina", async ({
  page,
  baseURL,
}) => {
  test.skip(isMobile(), "Solo computer");
  await couple(async (creator) => {
    await open(page, creator, baseURL);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(text(page, "Non da soli.")).toBeVisible();
    await expect(
      text(page, "Puoi invitare altre persone dopo, da «Il tuo Nest»."),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Copia il link", exact: true })
      .filter(visible)
      .click();
    await expect(toast(page)).toBeVisible();
    await expect(button(page, "Manda di nuovo il link")).toBeVisible();
    await expect(button(page, "Continua")).toBeFocused();
  });
});
