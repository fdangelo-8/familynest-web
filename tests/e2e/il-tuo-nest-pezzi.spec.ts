import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  formatMonthYear,
  formatPastDay,
  formatPlainDay,
  formatValidity,
} from "../../src/lib/datetime";
import {
  colorWithArticle,
  MEMBER_COLOR_CODES,
} from "../../src/lib/member-colors";
import { colorHelp } from "../../src/components/invito/invite-text";
import { waitHydrated } from "../fixtures/esplora";

// #618: pieces shared by «Il tuo Nest» (A13 #546, A21 #554). The pure
// functions are checked here; the pieces on the gallery of `/design-system`.
// «Now» of the functions: 27/11/2026 at 10:00 in Rome (09:00 UTC).

const NOW = new Date("2026-11-27T09:00:00Z");
const tid = (page: Page, id: string) => page.getByTestId(id);

test.describe("C3 · formati", () => {
  test("CA-17: formatPastDay", () => {
    const at = [
      "2026-11-26T23:30:00Z", // 27/11 at 00:30 in Rome
      "2026-11-26T22:59:00Z", // 26/11 at 23:59
      "2026-11-12T12:00:00Z",
      "2026-11-08T12:00:00Z",
      "2026-11-11T12:00:00Z",
      "2025-12-12T12:00:00Z",
    ];
    expect(at.map((value) => formatPastDay(value, NOW))).toEqual([
      "oggi",
      "ieri",
      "il 12 novembre",
      "l'8 novembre",
      "l'11 novembre",
      "il 12 dicembre 2025",
    ]);
  });

  test("CA-18 e CA-19: formatValidity", () => {
    expect(formatValidity("2026-12-04T09:00:00Z", NOW)).toBe(
      "vale ancora 7 giorni",
    );
    expect(formatValidity("2026-11-28T08:00:00Z", NOW)).toBe(
      "vale ancora 1 giorno",
    );
    expect(formatValidity("2026-11-27T17:00:00Z", NOW)).toBe(
      "vale fino a oggi alle 18:00",
    );
    expect(formatValidity(NOW, NOW)).toBeNull();
    expect(formatValidity("2026-11-26T09:00:00Z", NOW)).toBeNull();
    // Change of clocks (28/03/2027): still 7 calendar days.
    expect(
      formatValidity("2027-04-02T08:00:00Z", new Date("2027-03-26T09:00:00Z")),
    ).toBe("vale ancora 7 giorni");
  });

  test("formatPlainDay: giorno, mese e anno, senza giorno della settimana", () => {
    expect(formatPlainDay("2017-05-14")).toBe("14 maggio 2017");
    expect(formatPlainDay("2026-01-01")).toBe("1 gennaio 2026");
  });

  test("CA-20: formatMonthYear con e senza maiuscola", () => {
    const at = "2026-08-31T22:30:00Z";
    expect(formatMonthYear(at, { capitalized: false })).toBe("settembre 2026");
    expect(formatMonthYear(at)).toBe("Settembre 2026");
  });

  test("CA-21 e CA-22: articolo dei colori e ordine", () => {
    expect(MEMBER_COLOR_CODES.map((code) => colorWithArticle(code))).toEqual([
      "il corallo",
      "il glicine",
      "la menta",
      "il blu",
      // «il rosa», as in the tavola 02 of the mockup.
      "il rosa",
      "l'azzurro",
      "la sabbia",
      "l'ardesia",
      "l'ambra",
      "la cannella",
    ]);
    expect([...MEMBER_COLOR_CODES]).toEqual([
      "pomodoro",
      "glicine",
      "salvia",
      "cobalto",
      "peonia",
      "ceruleo",
      "lampone",
      "basilico",
      "zafferano",
      "cannella",
    ]);
    expect(
      readFileSync("src/components/invito/invite-text.ts", "utf8"),
    ).not.toMatch(/function colorWithArticle/);
    // The invitation texts agree with the gender.
    expect(colorHelp("Marco", "peonia")).toBe(
      "Marco ti aveva dato il rosa. I colori spenti sono già di qualcun altro.",
    );
    expect(colorHelp(null, "peonia")).toContain("Ti era stato dato il rosa.");
    expect(colorHelp(null, "salvia")).toContain("Ti era stata data la menta.");
  });
});

test.describe("C5 e regole comuni", () => {
  test("CA-27: INVITE_MAIL_AVAILABLE è definito una volta, false, fisso", () => {
    const source = readFileSync("src/lib/invitations.ts", "utf8");
    expect(source).toMatch(/export const INVITE_MAIL_AVAILABLE = false;/);
    expect(source.match(/INVITE_MAIL_AVAILABLE\s*=/g)).toHaveLength(1);
  });

  test("CA-15: AddMemberSheet non chiama Supabase, fetch o console", () => {
    const source = readFileSync(
      "src/components/ui/MemberSheet/AddMemberSheet.tsx",
      "utf8",
    );
    expect(source).not.toMatch(/supabase|fetch\(|console\./i);
  });
});

test.describe("galleria · pezzi di «Il tuo Nest»", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/design-system");
    await waitHydrated(tid(page, "ds-riga-persona"));
  });

  test("CA-28 e CA-29: il sottotitolo c'è solo con la forma del computer", async ({
    page,
  }, info) => {
    const sub = tid(page, "ds-barra-sottotitolo").locator(
      "p.barra-alto__sotto",
    );
    if (info.project.name === "mobile") {
      await expect(sub).toHaveCount(0);
      return;
    }
    await expect(sub).toHaveText(
      "Casa Bianchi · 4 persone, 2 animali, 1 invito in attesa",
    );
    await expect(sub).toHaveAttribute("id", "barra-alto-sotto");
    await expect(sub).not.toHaveAttribute("aria-hidden", /.*/);
    await expect(sub).toHaveCSS("font-weight", "400");
    await expect(sub.locator("..")).toHaveCSS("align-items", "baseline");
  });

  test("CA-35: riga con il pallino, alta 72, un solo link", async ({
    page,
  }) => {
    const link = tid(page, "ds-riga-persona").getByRole("link", {
      name: "Sofia 9 anni",
      exact: true,
    });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(Math.abs(box!.height - 72)).toBeLessThanOrEqual(1);
    const avatar = link.locator(".avatar");
    const avatarBox = await avatar.boundingBox();
    expect(Math.round(avatarBox!.width)).toBe(40);
    expect(Math.round(avatarBox!.height)).toBe(40);
    await expect(avatar).toHaveText("S");
    await expect(avatar).toHaveCSS("font-weight", "700");
  });

  test("CA-38 e CA-39: titolo di gruppo con il + a destra", async ({
    page,
  }) => {
    const group = tid(page, "ds-titolo-gruppo");
    const heading = group.getByRole("heading", { level: 2 });
    await expect(heading).toHaveAccessibleName("Persone 4");
    const plus = group.getByRole("button", { name: "Invita una persona" });
    const h = await heading.boundingBox();
    const p = await plus.boundingBox();
    expect(p!.x).toBeGreaterThan(h!.x);
    expect(
      Math.abs(h!.y + h!.height / 2 - (p!.y + p!.height / 2)),
    ).toBeLessThanOrEqual(1);
    expect((await group.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(group.locator(".titolo-gruppo__conto")).toHaveCSS(
      "font-weight",
      "400",
    );
  });

  test("CA-40: il riquadro non ha niente che prende il fuoco", async ({
    page,
  }) => {
    const box = tid(page, "ds-riquadro-nest");
    await expect(box).toContainText("Per ora ci sei solo tu");
    await expect(box).toHaveCSS("border-top-style", "solid");
    await expect(box.locator("a, button, [tabindex]")).toHaveCount(0);
    await expect(box.locator(".riquadro-nest__titolo")).toHaveCSS(
      "font-weight",
      "700",
    );
  });

  test("CA-41: le sei icone nuove ci sono nello sprite", async ({ page }) => {
    for (const name of [
      "dog",
      "cat",
      "message-circle",
      "message-square",
      "mail",
      "flag",
    ]) {
      await expect(page.locator(`symbol#i-${name}`)).toHaveCount(1);
    }
  });

  test("CA-1, CA-5, CA-9: il foglio «Aggiungi una persona o un animale»", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-animale-errore").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName(
      "Aggiungi una persona o un animale",
    );
    await expect(
      dialog.getByRole("group", { name: "Chi è" }).getByRole("button"),
    ).toHaveText(["Adulto", "Figlio o figlia", "Animale"]);
    await expect(
      dialog.getByRole("button", { name: "Cane", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByLabel("Data di nascita")).toHaveCount(0);
    const radios = dialog.getByRole("radiogroup").getByRole("radio");
    await expect(radios).toHaveCount(10);
    await expect(radios.nth(0)).toHaveAccessibleName("Corallo, già di Marco");
    await expect(radios.nth(1)).toHaveAccessibleName("Glicine, già di Laura");
    await expect(radios.nth(4)).toHaveAccessibleName("Rosa");
    await expect(radios.nth(8)).toHaveAccessibleName("Ambra");
    // Empty name: the error comes under the field and the field has the focus (CA-6).
    await dialog.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(dialog.getByLabel("Nome")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(
      dialog.getByText("Scrivi il nome per continuare."),
    ).toBeVisible();
    await expect(dialog.getByLabel("Nome")).toBeFocused();
  });
});
