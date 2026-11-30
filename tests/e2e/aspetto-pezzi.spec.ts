import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { APP_VERSION } from "../../src/lib/app-version";
import {
  APPEARANCE_COOKIE,
  appearanceFromMode,
  appearanceToMode,
  applyAppearance,
  parseAppearance,
  readAppearanceCookie,
} from "../../src/lib/appearance";

// Pieces of the look and of the version (#672, part 1 of #623): the cookie
// `familynest_aspetto`, `data-aspetto` on <html>, `applyAppearance`,
// `APP_VERSION`, the icons «moon» and «monitor» (the sprite count is in
// design-system.spec.ts). The page that changes the look is A18 (#551).

test.describe("funzioni pure dell'aspetto", () => {
  test("solo tre parole valgono, il resto è «sistema»", () => {
    expect(parseAppearance("chiaro")).toBe("chiaro");
    expect(parseAppearance("scuro")).toBe("scuro");
    expect(parseAppearance("sistema")).toBe("sistema");
    for (const raw of ["", "dark", "SCURO", '"><script>', undefined, null, 3]) {
      expect(parseAppearance(raw), String(raw)).toBe("sistema");
    }
  });

  test("dal profilo (light, dark, system) e ritorno", () => {
    expect(appearanceFromMode("light")).toBe("chiaro");
    expect(appearanceFromMode("dark")).toBe("scuro");
    expect(appearanceFromMode("system")).toBe("sistema");
    expect(appearanceFromMode(null)).toBe("sistema");
    expect(appearanceFromMode(undefined)).toBe("sistema");
    for (const mode of ["light", "dark", "system"] as const) {
      expect(appearanceToMode(appearanceFromMode(mode))).toBe(mode);
    }
  });

  test("lettura della stringa dei cookie del browser", () => {
    expect(readAppearanceCookie("")).toBe("sistema");
    expect(readAppearanceCookie("a=1; familynest_aspetto=scuro; b=2")).toBe(
      "scuro",
    );
    expect(readAppearanceCookie("xfamilynest_aspetto=scuro")).toBe("sistema");
    expect(readAppearanceCookie("familynest_aspetto=<x>")).toBe("sistema");
  });

  test("CA-12: applyAppearance cambia html e scrive il cookie, senza ricaricare", () => {
    const globals = globalThis as unknown as Record<string, unknown>;
    const written: string[] = [];
    const doc = {
      documentElement: { dataset: {} as Record<string, string> },
      set cookie(value: string) {
        written.push(value);
      },
      get cookie() {
        return "";
      },
    };
    const previous = { document: globals.document, window: globals.window };
    globals.document = doc;
    globals.window = { location: { protocol: "https:" } };
    try {
      applyAppearance("scuro");
    } finally {
      globals.document = previous.document;
      globals.window = previous.window;
    }
    expect(doc.documentElement.dataset.aspetto).toBe("scuro");
    expect(written).toHaveLength(1);
    expect(written[0]).toContain(`${APPEARANCE_COOKIE}=scuro`);
    expect(written[0]).toContain("path=/");
    expect(written[0]).toContain("samesite=lax");
    expect(written[0]).toContain("secure");
  });
});

test.describe("versione dell'app", () => {
  test("CA-16: APP_VERSION è la version di package.json", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
      version: string;
    };
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  test("CA-17: nei file mandati al browser non c'è il resto di package.json", () => {
    const root = join(".next", "static");
    test.skip(!existsSync(root), "Serve la build di produzione (.next/static)");
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
      });
    for (const file of walk(root).filter((f) => /\.(js|css)$/.test(f))) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toContain("devDependencies");
      expect(text, file).not.toContain("@playwright/test");
    }
  });
});

test.describe("senza JavaScript: l'attributo viene dal server", () => {
  test.use({ javaScriptEnabled: false });

  for (const [cookie, expected] of [
    ["scuro", "scuro"],
    ["chiaro", "chiaro"],
    ["sistema", "sistema"],
    ["", "sistema"],
  ] as const) {
    test(`CA-9: cookie «${cookie}» su una pagina pubblica dà data-aspetto «${expected}»`, async ({
      page,
      baseURL,
    }) => {
      if (cookie) {
        await page
          .context()
          .addCookies([
            { name: APPEARANCE_COOKIE, value: cookie, url: baseURL as string },
          ]);
      }
      await page.goto("/privacy");
      await expect(page.locator("html")).toHaveAttribute(
        "data-aspetto",
        expected,
      );
    });
  }

  test("CA-13: un valore strano nel cookie diventa «sistema» e non finisce nel documento", async ({
    page,
    baseURL,
  }) => {
    const evil = encodeURIComponent('"><script>window.pwned=1</script>');
    await page
      .context()
      .addCookies([
        { name: APPEARANCE_COOKIE, value: evil, url: baseURL as string },
      ]);
    const response = await page.goto("/privacy");
    const html = await response!.text();
    await expect(page.locator("html")).toHaveAttribute(
      "data-aspetto",
      "sistema",
    );
    expect(html).not.toContain("pwned");
    expect(html).not.toContain("<script>window");
  });
});

test.describe("uscita", () => {
  test("CA-15: «Esci» cancella il cookie dell'aspetto", async ({
    request,
    baseURL,
  }) => {
    const response = await request.post("/auth/signout", {
      maxRedirects: 0,
      headers: { cookie: `${APPEARANCE_COOKIE}=scuro` },
    });
    expect(response.status()).toBe(303);
    const cookie = response
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value)
      .find((value) => value.startsWith(`${APPEARANCE_COOKIE}=`));
    expect(cookie, String(baseURL)).toBeDefined();
    expect(cookie).toMatch(/^familynest_aspetto=;/);
    expect(cookie).toMatch(/expires=Thu, 01 Jan 1970/i);
    expect(cookie).toContain("Path=/");
  });
});

test.describe("con una persona dentro", () => {
  test("il profilo vince sul cookie: «sistema» dal profilo corregge un cookie «scuro»", async ({
    page,
    baseURL,
  }) => {
    test.skip(!usersConfigured("A"), skipReason("A"));
    await signInAs(page.context(), baseURL as string, "A");
    await page
      .context()
      .addCookies([
        { name: APPEARANCE_COOKIE, value: "scuro", url: baseURL as string },
      ]);
    await page.goto("/oggi");
    await expect(page.getByRole("main")).toBeVisible();
    // The seeded profile has no choice (`system`): the page is corrected and
    // the cookie rewritten (CA-11: the choice is of who made it).
    await expect(page.locator("html")).toHaveAttribute(
      "data-aspetto",
      "sistema",
    );
    await expect
      .poll(
        async () =>
          (await page.context().cookies(baseURL as string)).find(
            (c) => c.name === APPEARANCE_COOKIE,
          )?.value,
      )
      .toBe("sistema");
  });

  test("CA-9: con il cookie giusto, senza JavaScript, la pagina dell'app ha già l'attributo", async ({
    browser,
    baseURL,
  }) => {
    test.skip(!usersConfigured("A"), skipReason("A"));
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      await signInAs(context, baseURL as string, "A");
      await context.addCookies([
        { name: APPEARANCE_COOKIE, value: "scuro", url: baseURL as string },
      ]);
      const page = await context.newPage();
      await page.goto(`${baseURL}/oggi`);
      await expect(page.locator("html")).toHaveAttribute(
        "data-aspetto",
        "scuro",
      );
    } finally {
      await context.close();
    }
  });
});
