import { readdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { isKnownRoute, KNOWN_ROUTES } from "../../src/known-routes";
import {
  createPasswordUser,
  signInContext,
} from "../fixtures/accesso-password";
import { needStack } from "../fixtures/accesso-principale";

// The status of an unknown address (#1092, CA-1 of #556): 404 with and without
// a session. The two projects run every test at 390 and at 1280 px.

test.use({ locale: "it-IT" });

const UNKNOWN = "/indirizzo-che-non-esiste";

test("senza accesso: stato 404 e si arriva a /accesso", async ({ page }) => {
  for (const address of [UNKNOWN, "/un/indirizzo/lungo?a=1"]) {
    const response = await page.goto(address);
    expect(response?.status(), address).toBe(404);
    await expect(page).toHaveURL(/\/accesso$/);
  }
});

test("con l'accesso: stato 404 e la pagina della 404 dentro la cornice", async ({
  page,
  baseURL,
}) => {
  await needStack();
  const user = await createPasswordUser({ nest: true });
  try {
    await signInContext(page.context(), baseURL!, user);
    const response = await page.goto(UNKNOWN);
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Qui non c'è niente" }),
    ).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("link", { name: "Torna a Oggi" })
      .click();
    await expect(page).toHaveURL(/\/oggi$/);
    // A page that exists keeps its status.
    const known = await page.goto("/oggi");
    expect(known?.status()).toBe(200);
  } finally {
    await user.remove();
  }
});

/** The route of every `page.tsx` and `route.ts` under `src/app`. */
function routesOnDisk(directory: string, segments: string[] = []): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      // The overlay and the catch-all are not addresses of their own.
      if (entry.name.startsWith("@") || entry.name.startsWith("[..."))
        return [];
      const next = entry.name.startsWith("(")
        ? segments
        : [...segments, entry.name];
      return routesOnDisk(path.join(directory, entry.name), next);
    }
    return /^(page\.tsx|route\.ts)$/.test(entry.name)
      ? [`/${segments.join("/")}`]
      : [];
  });
}

test("l'elenco degli indirizzi del proxy è quello di src/app", () => {
  const onDisk = routesOnDisk(path.join(process.cwd(), "src/app"));
  expect([...KNOWN_ROUTES].sort()).toEqual([...new Set(onDisk)].sort());
  expect(isKnownRoute("/figli/abc")).toBe(true);
  expect(isKnownRoute("/figli/abc/altro")).toBe(false);
  expect(isKnownRoute(UNKNOWN)).toBe(false);
});
