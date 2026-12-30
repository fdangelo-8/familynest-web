import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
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
import { THEME_COLOR_DARK } from "../../src/lib/pwa";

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
    // The two `meta name="theme-color"` of an app page (#148): they follow the
    // look too, without a reload.
    const themeMetas = ["light", "dark"].map((scheme) => {
      const attributes: Record<string, string> = {
        media: `(prefers-color-scheme: ${scheme})`,
      };
      return {
        getAttribute: (name: string) => attributes[name] ?? null,
        setAttribute: (name: string, value: string) => {
          attributes[name] = value;
        },
      };
    });
    const doc = {
      documentElement: { dataset: {} as Record<string, string> },
      querySelectorAll: (selector: string) =>
        selector === 'meta[name="theme-color"]' ? themeMetas : [],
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
    expect(themeMetas.map((meta) => meta.getAttribute("content"))).toEqual([
      THEME_COLOR_DARK,
      THEME_COLOR_DARK,
    ]);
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

const colorSchemeOf = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
// The build minifies colours (`#fff`): spelled out before the comparison.
const paperOf = async (page: Page) => {
  const value = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--color-carta")
      .trim()
      .toLowerCase(),
  );
  return /^#[0-9a-f]{3}$/.test(value)
    ? `#${[...value.slice(1)].map((c) => c + c).join("")}`
    : value;
};

// The pages with no account follow the system (decision 3 of #623): fixed
// «sistema», static, no cookie read. A cookie left by someone else changes
// nothing there.
test.describe("pagine senza account: sempre «sistema»", () => {
  test.use({ javaScriptEnabled: false });

  for (const cookie of ["scuro", "chiaro", ""]) {
    test(`cookie «${cookie}» su /privacy e /termini: data-aspetto «sistema»`, async ({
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
      for (const route of ["/privacy", "/termini", "/accesso"]) {
        await page.goto(route);
        await expect(page.locator("html"), route).toHaveAttribute(
          "data-aspetto",
          "sistema",
        );
      }
    });
  }

  for (const system of ["light", "dark"] as const) {
    test(`CA-9, CA-10: «sistema» con il sistema ${system === "dark" ? "scuro" : "chiaro"}: color-scheme «light dark» e colori del sistema`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: system });
      await page.goto("/privacy");
      expect(await colorSchemeOf(page)).toBe("light dark");
      expect(await paperOf(page)).toBe(
        system === "dark" ? "#0f1819" : "#ffffff",
      );
    });
  }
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

  // The pages of the app read the cookie on the server: no script runs.
  for (const [cookie, system, expected, scheme] of [
    ["scuro", "light", "scuro", "dark"],
    ["chiaro", "dark", "chiaro", "light"],
    ["sistema", "dark", "sistema", "light dark"],
    ["sistema", "light", "sistema", "light dark"],
    ["", "dark", "sistema", "light dark"],
  ] as const) {
    test(`CA-9, CA-10: cookie «${cookie}» e sistema ${system}, senza JavaScript: «${expected}» e color-scheme «${scheme}»`, async ({
      browser,
      baseURL,
    }) => {
      test.skip(!usersConfigured("A"), skipReason("A"));
      const context = await browser.newContext({
        javaScriptEnabled: false,
        colorScheme: system,
      });
      try {
        await signInAs(context, baseURL as string, "A");
        if (cookie) {
          await context.addCookies([
            {
              name: APPEARANCE_COOKIE,
              value: cookie,
              url: baseURL as string,
            },
          ]);
        }
        const page = await context.newPage();
        await page.goto(`${baseURL}/oggi`);
        await expect(page.locator("html")).toHaveAttribute(
          "data-aspetto",
          expected,
        );
        expect(await colorSchemeOf(page)).toBe(scheme);
        const dark =
          scheme === "dark" || (scheme === "light dark" && system === "dark");
        expect(await paperOf(page)).toBe(dark ? "#0f1819" : "#ffffff");
      } finally {
        await context.close();
      }
    });
  }

  test("CA-13: un valore strano nel cookie diventa «sistema» e non finisce nel documento", async ({
    browser,
    baseURL,
  }) => {
    test.skip(!usersConfigured("A"), skipReason("A"));
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      await signInAs(context, baseURL as string, "A");
      const evil = encodeURIComponent('"><script>window.pwned=1</script>');
      await context.addCookies([
        { name: APPEARANCE_COOKIE, value: evil, url: baseURL as string },
      ]);
      const page = await context.newPage();
      const response = await page.goto(`${baseURL}/oggi`);
      const html = await response!.text();
      await expect(page.locator("html")).toHaveAttribute(
        "data-aspetto",
        "sistema",
      );
      expect(html).not.toContain("pwned");
      expect(html).not.toContain("<script>window");
    } finally {
      await context.close();
    }
  });
});

// The read of the profile happens on the server: the browser cannot make it
// fail, so CA-14 is checked in the code. A failed read gives `appearance: null`
// (no `FAILED` frame, no error page) and the sync leaves page and cookie as
// they are: without a cookie «sistema»; with the cookie «scuro» the page
// stays dark (the closest to the choice, declared in the PR).
test.describe("CA-14: lettura del profilo che non va", () => {
  test("il quadro non fallisce e la pagina resta com'è", () => {
    const frame = readFileSync("src/lib/nest-frame.ts", "utf8");
    expect(frame).toMatch(/profile\.error \|\| !profile\.data\s*\? null/);
    const sync = readFileSync(
      "src/components/ui/AppFrame/AppearanceSync.tsx",
      "utf8",
    );
    expect(sync).toContain("if (appearance === null) return;");
  });
});
