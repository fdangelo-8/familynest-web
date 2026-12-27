import { execFileSync } from "node:child_process";
import { createLocalAdminClient } from "../fixtures/admin-locale";
import { expect, test, type Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { SEED_HOME_A } from "../fixtures/invito";

// #196 (F2 token e font): the colour of the people on /nest, with the seed.
// A = Marco (Nest A, Casa D'Angelo), B2 = Paolo (Nest B, Casa Bianchi).

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

// The linked rows of «Persone» and «Animali» of /nest (A13, #546).
const rows = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("link")
    .filter({ hasNotText: "Impostazioni del Nest" });

test("CA-19 (parte): la PR non contiene file in supabase/", () => {
  // Meaningful only on the branch of #196; elsewhere the list of changed
  // files says nothing about this issue (same approach as CA-22 of #52).
  const run = (args: string[]): string | null => {
    try {
      return execFileSync("git", ["-c", "safe.directory=*", ...args], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      return null;
    }
  };
  const branch =
    process.env.GITHUB_HEAD_REF ||
    process.env.GITHUB_REF_NAME ||
    run(["rev-parse", "--abbrev-ref", "HEAD"]) ||
    "";
  if (!/(^|\/)token-font$/.test(branch)) return;
  let diff = run(["diff", "--name-only", "origin/main...HEAD"]);
  if (diff === null) {
    run([
      "fetch",
      "--no-tags",
      "--deepen=200",
      "origin",
      "+main:refs/remotes/origin/main",
    ]);
    diff = run(["diff", "--name-only", "origin/main...HEAD"]);
  }
  expect(
    diff,
    "storia comune con origin/main non disponibile: CA-19 non verificabile",
  ).not.toBeNull();
  const inSupabase = (diff ?? "")
    .split("\n")
    .filter((file) => file.startsWith("supabase/"));
  expect(inSupabase).toEqual([]);
});

test.describe("colori delle persone su /nest", () => {
  // One guard for the seeded users and the administrative key (read only).
  test.beforeEach(() => {
    test.skip(
      !usersConfigured("A", "B2") || !secretKey || !supabaseUrl,
      `${skipReason("A", "B2")}; serve anche SUPABASE_SECRET_KEY`,
    );
  });

  test("CA-19: Marco ha l'avatar corallo e nel database è ancora pomodoro", async ({
    page,
    baseURL,
  }) => {
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto("/nest");
    // A13 (#546): in the seed Laura has no account, so she is in «In attesa»
    // without a link; the linked rows are Marco, Sofia, Tommaso and Biscotto.
    await expect(rows(page)).toHaveCount(4);
    const marco = rows(page).filter({ hasText: "Marco" });
    await expect(marco.getByText("Tu", { exact: true })).toBeVisible();
    await expect(marco.locator(".avatar")).toHaveCSS(
      "background-color",
      "rgb(242, 118, 92)",
    );

    // Administrative role only to read the stored code, never to write.
    const admin = createLocalAdminClient();
    const { data, error } = await admin
      .from("household_members")
      .select("color")
      .eq("household_id", SEED_HOME_A)
      .eq("name", "Marco");
    expect(error).toBeNull();
    expect(data).toEqual([{ color: "pomodoro" }]);
  });

  test("CA-20 (isolamento): Paolo vede solo i membri di Casa Bianchi", async ({
    page,
    baseURL,
  }) => {
    await signInAs(page.context(), baseURL as string, "B2");
    await page.goto("/nest");
    // Wait for the loaded page first: during streaming there are two <main>.
    await expect(
      page.getByRole("heading", { level: 2, name: "Persone 3" }),
    ).toBeVisible();
    // While the page streams, a second title stays for a moment in a hidden
    // part of the document: wait until there is only one, then read it.
    const title = page.getByRole("heading", { level: 1, includeHidden: true });
    await expect(title).toHaveCount(1);
    await expect(title).toHaveText("Il tuo Nest");
    // Paolo, Giulia and Leo; Anna is waiting and her row has no link.
    await expect(rows(page)).toHaveCount(3);
    const avatars = await rows(page).locator(".avatar").count();
    expect(avatars).toBe(3);
    for (const name of ["Marco", "Laura", "Sofia", "Tommaso", "Biscotto"]) {
      await expect(page.getByText(name, { exact: false })).toHaveCount(0);
    }
    // The page of Nest B never carries the id of Nest A.
    const html = await (await page.request.get("/nest")).text();
    expect(html).not.toContain(SEED_HOME_A);
  });
});
