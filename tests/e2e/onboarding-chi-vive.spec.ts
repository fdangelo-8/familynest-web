import { expect, test } from "@playwright/test";
import {
  greeting,
  memberNameFor,
  nestNameFor,
} from "../../src/components/onboarding/names";
import {
  admin,
  button,
  isMobile,
  steps,
  text,
  visible,
  withCreator,
  withUser,
  openStep,
  signIn,
} from "../fixtures/primo-avvio";
import type { ThrowawayUser } from "../fixtures/throwaway-user";

// First start, step 1 «Chi vive con te?» (A21 #554 CA-1..CA-4; still valid
// criteria of #12 and #69). Every test that writes uses a throwaway user.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const QUESTION = "Chi vive con te?";
const NOTE =
  "Scegli una risposta per continuare: potrai cambiarla dalle impostazioni.";
const CARDS: [string, string, string][] = [
  ["Per conto mio", "Per organizzare le tue giornate", "single"],
  ["In coppia", "Voi due, sotto lo stesso tetto", "couple"],
  [
    "In famiglia, con figli",
    "Con i profili dei figli, la scuola e la lista dei desideri",
    "family_with_children",
  ],
  ["Con coinquilini", "Spesa e cose da fare in comune", "roommates"],
];

async function nestOf(user: ThrowawayUser) {
  const { data, error } = await admin()
    .from("household_members")
    .select("name, color, households(name, household_type)")
    .eq("user_id", user.id);
  if (error) throw new Error("Lettura del Nest di prova fallita");
  return data;
}

test("CA-4: senza sessione le cinque pagine del primo avvio portano a /accesso", async ({
  page,
}) => {
  for (const path of [
    "/onboarding",
    "/onboarding/persone",
    "/onboarding/calendario",
    "/onboarding/invito",
    "/onboarding/pronto",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/accesso/);
  }
});

test.describe("regole dei nomi (#12 §4, CA-13)", () => {
  test("nome, cognome, nome del Nest, saluto e limiti", () => {
    expect(nestNameFor("Ilaria De Santis")).toBe("Casa De Santis");
    expect(memberNameFor("Ilaria De Santis")).toBe("Ilaria");
    expect(nestNameFor("  Marco   D'Angelo ")).toBe("Casa D'Angelo");
    expect(nestNameFor("Ilaria")).toBe("Casa di Ilaria");
    expect(nestNameFor(null)).toBe("Casa mia");
    expect(memberNameFor("")).toBe("Io");
    expect(greeting("Chiara Neri")).toBe("Ciao Chiara");
    expect(greeting("")).toBe("Ciao");
    const long = `${"a".repeat(45)} ${"b".repeat(70)}`;
    expect(memberNameFor(long)).toBe("a".repeat(40));
    expect(nestNameFor(long)).toHaveLength(60);
  });
});

test("CA-1: saluto, titolo, quattro schede, nota e «Continua» spento", async ({
  page,
  baseURL,
}) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    const response = await page.goto("/onboarding");
    // Old CA-14: neither the email nor the user id is in the HTML.
    const html = await response!.text();
    expect(html).not.toContain(user.email);
    expect(html).not.toContain(user.id);
    await expect(page).toHaveTitle("FamilyNest · Chi vive con te?");
    await expect(text(page, "Ciao Marco")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(QUESTION);
    await expect(steps(page, 1, 4)).toBeVisible();
    const radios = page
      .getByRole("radiogroup", { name: QUESTION })
      .getByRole("radio");
    await expect(radios).toHaveCount(4);
    for (const [i, [title, line]] of CARDS.entries()) {
      await expect(radios.nth(i)).toContainText(title);
      await expect(radios.nth(i)).toContainText(line);
      await expect(radios.nth(i)).toHaveAttribute("aria-checked", "false");
    }
    await expect(text(page, NOTE)).toBeVisible();
    await expect(button(page, "Continua")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(button(page, "Continua")).toHaveAccessibleDescription(NOTE);
    // Enter never chooses inside the group.
    await radios.nth(0).focus();
    await page.keyboard.press("Enter");
    await expect(radios.nth(0)).toHaveAttribute("aria-checked", "false");
    await button(page, "Continua").click({ force: true });
    await expect(page).toHaveURL(/\/onboarding$/);
    expect(await nestOf(user)).toHaveLength(0);
  });
});

for (const [index, [title, , type]] of CARDS.entries()) {
  test(`CA-2: «${title}» con la tastiera crea il Nest di tipo ${type}`, async ({
    page,
    baseURL,
  }) => {
    await withUser("Marco Bianchi", async (user) => {
      await signIn(page, user, baseURL);
      await openStep(page, "/onboarding", QUESTION);
      const radios = page.getByRole("radio");
      await radios.nth(0).focus();
      for (let i = 0; i < index; i += 1) {
        await page.keyboard.press("ArrowDown");
      }
      await page.keyboard.press("Space");
      await expect(radios.nth(index)).toHaveAttribute("aria-checked", "true");
      await expect(text(page, NOTE)).toHaveCount(0);
      await expect(steps(page, 1, type === "single" ? 3 : 4)).toBeVisible();
      await button(page, "Continua").click();
      await expect(page).toHaveURL(/\/onboarding\/persone$/);
      expect(await nestOf(user)).toEqual([
        {
          name: "Marco",
          color: "pomodoro",
          households: { name: "Casa Bianchi", household_type: type },
        },
      ]);
    });
  });
}

test("CA-3: se la creazione non riesce c'è l'avviso con «Riprova», nessun Nest; riprovando riesce", async ({
  page,
  baseURL,
}) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await openStep(page, "/onboarding", QUESTION);
    let fail = true;
    await page.route("**/onboarding", async (route) => {
      if (route.request().method() === "POST" && fail) {
        await route.abort("failed");
        return;
      }
      await route.continue();
    });
    await page.getByRole("radio", { name: /In coppia/ }).click();
    await button(page, "Continua").click();
    const alert = page.getByRole("alert").filter({ hasText: "Nest" });
    await expect(alert).toContainText(
      "Non siamo riusciti a creare il tuo Nest. Controlla la connessione e riprova.",
    );
    await expect(alert).toBeFocused();
    await expect(page).toHaveURL(/\/onboarding$/);
    expect(await nestOf(user)).toHaveLength(0);
    fail = false;
    await alert.getByRole("button", { name: "Riprova" }).click();
    await expect(page).toHaveURL(/\/onboarding\/persone$/);
    expect(await nestOf(user)).toHaveLength(1);
  });
});

test("CA-3: se il server rifiuta la creazione, l'avviso dice che è un problema nostro e non nasce nessun Nest", async ({
  page,
  baseURL,
}) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await openStep(page, "/onboarding", QUESTION);
    // The request reaches the server with an answer it does not accept: the
    // action answers with its error, as when `create_household` fails.
    let tamper = true;
    await page.route("**/onboarding", async (route) => {
      if (route.request().method() === "POST" && tamper) {
        const body = route.request().postData() ?? "";
        expect(body).toContain('"coppia"');
        await route.continue({
          postData: body.replace('"coppia"', '"nessuno"'),
        });
        return;
      }
      await route.continue();
    });
    await page.getByRole("radio", { name: /In coppia/ }).click();
    await button(page, "Continua").click();
    const alert = page.getByRole("alert").filter({ hasText: "Nest" });
    await expect(alert).toContainText(
      "Non siamo riusciti a creare il tuo Nest per un problema nostro. Riprova tra qualche minuto.",
    );
    await expect(alert).toBeFocused();
    await expect(alert.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(page).toHaveURL(/\/onboarding$/);
    expect(await nestOf(user)).toHaveLength(0);
    tamper = false;
    await alert.getByRole("button", { name: "Riprova" }).click();
    await expect(page).toHaveURL(/\/onboarding\/persone$/);
    expect(await nestOf(user)).toHaveLength(1);
  });
});

test("un solo invio con due tocchi (#12 CA-15) e la risposta cambiata da ?cambia=1 (#13 CA-27)", async ({
  page,
  baseURL,
}) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await openStep(page, "/onboarding", QUESTION);
    let posts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST") posts += 1;
    });
    await page.getByRole("radio", { name: /In coppia/ }).click();
    await button(page, "Continua").dblclick();
    await expect(page).toHaveURL(/\/onboarding\/persone$/);
    expect(posts).toBe(1);

    await openStep(page, "/onboarding?cambia=1", QUESTION);
    await expect(
      page.getByRole("radio", { name: /In coppia/ }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(text(page, NOTE)).toHaveCount(0);
    await page.getByRole("radio", { name: /Con coinquilini/ }).click();
    await button(page, "Continua").click();
    await expect(page).toHaveURL(/\/onboarding\/persone$/);
    const nests = await nestOf(user);
    expect(nests).toHaveLength(1);
    expect(nests[0]!.households).toEqual({
      name: "Casa Bianchi",
      household_type: "roommates",
    });
  });
});

test("«Indietro» chiude la sessione e porta a /accesso", async ({
  page,
  baseURL,
}) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await openStep(page, "/onboarding", QUESTION);
    const back = page.getByRole("button", { name: "Indietro" }).filter(visible);
    await expect(back).toHaveCount(1);
    await back.click();
    await expect(page).toHaveURL(/\/accesso/);
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/accesso/);
  });
});

test("chi ha già un Nest va a /oggi (#12 CA-2)", async ({ page, baseURL }) => {
  await withCreator("couple", [], async ({ user }) => {
    await signIn(page, user, baseURL);
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/oggi/);
  });
});

test("CA-39: al computer un solo h1 e le tacche in cima alla metà destra", async ({
  page,
  baseURL,
}) => {
  test.skip(isMobile(), "Solo computer");
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await openStep(page, "/onboarding", QUESTION);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(text(page, "Prima di tutto, la casa.")).toBeVisible();
    const box = await steps(page, 1, 4).boundingBox();
    expect(box!.x).toBeGreaterThan(1280 / 2);
    expect(box!.y).toBeLessThan(80);
  });
});
