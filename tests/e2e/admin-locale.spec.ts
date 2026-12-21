import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalSupabase,
  deleteTestUserByEmail,
  isLocalSupabaseUrl,
} from "../fixtures/admin-locale";

// Issue #931: the fixtures that use the administrative key refuse a Supabase
// URL that is not local, and delete by email only marked test accounts.

test.describe("admin fixtures safety (#931)", () => {
  test("only http on 127.0.0.1 or localhost is local", () => {
    expect(isLocalSupabaseUrl("http://127.0.0.1:54321")).toBe(true);
    expect(isLocalSupabaseUrl("http://localhost:54321")).toBe(true);
    for (const url of [
      undefined,
      "",
      "not a url",
      "https://127.0.0.1:54321",
      "https://example.supabase.co",
      "http://127.0.0.1.example.com",
      "http://localhost.example.com",
    ]) {
      expect(isLocalSupabaseUrl(url)).toBe(false);
    }
  });

  test("a remote URL is refused without printing it", () => {
    const remote = "https://example.supabase.co";
    expect(() => assertLocalSupabase(remote)).toThrow(/not local/);
    try {
      assertLocalSupabase(remote);
    } catch (failure) {
      expect(String(failure)).not.toContain("example.supabase.co");
    }
  });

  function fakeClient(users: object[]) {
    const deleted: string[] = [];
    const client = {
      auth: {
        admin: {
          listUsers: async () => ({ data: { users } }),
          deleteUser: async (id: string) => {
            deleted.push(id);
            return { error: null };
          },
        },
      },
    } as unknown as SupabaseClient;
    return { client, deleted };
  }

  test("an unmarked real account is not deleted, and the error hides the email", async () => {
    test.skip(
      !isLocalSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
      "needs the local Supabase URL",
    );
    const address = "persona.reale@famiglia.it";
    const { client, deleted } = fakeClient([
      { id: "u1", email: address, app_metadata: {} },
    ]);
    const failure = await deleteTestUserByEmail(client, address).catch(
      (error: unknown) => String(error),
    );
    expect(failure).toMatch(/not marked/);
    expect(failure).not.toContain("famiglia");
    expect(deleted).toEqual([]);
  });

  test("a marked test account is deleted", async () => {
    test.skip(
      !isLocalSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
      "needs the local Supabase URL",
    );
    const address = "marcato@famiglia.it";
    const { client, deleted } = fakeClient([
      {
        id: "u2",
        email: address,
        app_metadata: { familynest_test_user: true },
      },
    ]);
    await deleteTestUserByEmail(client, address);
    expect(deleted).toEqual(["u2"]);
  });

  test("an account registered by a test on the reserved domain is deleted", async () => {
    test.skip(
      !isLocalSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
      "needs the local Supabase URL",
    );
    const address = "nuovo-1@example.test";
    const { client, deleted } = fakeClient([
      { id: "u3", email: address, app_metadata: {} },
    ]);
    await deleteTestUserByEmail(client, address);
    expect(deleted).toEqual(["u3"]);
  });
});
