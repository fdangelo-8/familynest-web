// Creates (or updates) the end-to-end test users in the Supabase project, then
// rebuilds their Nests, members and invitations exactly as in supabase/seed.sql.
//
// Run with: npm run seed:test-users   (Node 22 strips the types, so only
// erasable TypeScript syntax is used here: no enums, `import type` only.)
//
// Idempotent: users are created or updated, the Nests of the test users are
// deleted and rebuilt. Nothing else is touched. Secrets are never printed.
//
// Safety: the script runs only against a local database (http://127.0.0.1:* or
// http://localhost:*) and refuses any other URL. Test accounts carry
// app_metadata.familynest_test_user = true. All checks run before the first write; an account without the marker, or a Nest
// shared with non-test accounts, stops the script with nothing written.
//
// Not transactional: if it stops after the cleanup, the test data stays
// incomplete until the script is run again.
//
// Consents (issue #882): A, B, B2 and C have the two required consents
// (get_my_consents() gives required_ok = true), as in supabase/seed.sql, so
// signing in never stops at /accesso/consensi. The optional user D (only when
// TEST_USER_D_EMAIL and TEST_USER_D_PASSWORD are both set) has no Nest and NO
// consents, for the tests of /accesso/consensi: if it has some (a test gave
// them), its test account is deleted and created again, because consents are
// never changed nor deleted one by one.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

const TEST_MARKER = "familynest_test_user";
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

type TestUserKey = "A" | "B" | "B2" | "C" | "D";
const USER_KEYS: TestUserKey[] = ["A", "B", "B2", "C"];
const OPTIONAL_USER_KEY: TestUserKey = "D";
// The test users that have the required consents (all but D).
const USERS_WITH_CONSENTS: TestUserKey[] = ["A", "B", "B2", "C"];
const FULL_NAMES: Record<TestUserKey, string> = {
  A: "Marco D'Angelo",
  B: "Giulia Bianchi",
  B2: "Paolo Bianchi",
  C: "Chiara Neri",
  D: "Sara Galli",
};

function fail(message: string): never {
  console.error(`seed-test-users: ${message}`);
  process.exit(1);
}

// Reads and validates every variable before any write. Messages carry names only.
function readConfig() {
  const names = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_SECRET_KEY",
    ...USER_KEYS.flatMap((k) => [
      `TEST_USER_${k}_EMAIL`,
      `TEST_USER_${k}_PASSWORD`,
    ]),
  ];
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length > 0) {
    fail(
      `missing environment variables: ${missing.join(", ")}. Nothing was written.`,
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return fail(
      "NEXT_PUBLIC_SUPABASE_URL is not a valid URL. Nothing was written.",
    );
  }
  // Test data is written only to the local database. Any other URL (the
  // FamilyNest remote project included, from any environment) stops the script.
  const isLocal =
    new URL(url).protocol === "http:" &&
    (host === "127.0.0.1" || host === "localhost");
  if (!isLocal) {
    fail(
      "NEXT_PUBLIC_SUPABASE_URL is not local (http://127.0.0.1:* or http://localhost:*): this script writes only to the local database. Nothing was written.",
    );
  }

  // D is optional: both of its variables or neither.
  const optionalEmail = `TEST_USER_${OPTIONAL_USER_KEY}_EMAIL`;
  const optionalPassword = `TEST_USER_${OPTIONAL_USER_KEY}_PASSWORD`;
  const hasOptional = !!process.env[optionalEmail];
  if (hasOptional !== !!process.env[optionalPassword]) {
    fail(
      `set both ${optionalEmail} and ${optionalPassword}, or neither. Nothing was written.`,
    );
  }
  const keys = hasOptional ? [...USER_KEYS, OPTIONAL_USER_KEY] : USER_KEYS;

  const users = keys.map((key) => ({
    key,
    email: (process.env[`TEST_USER_${key}_EMAIL`] as string)
      .trim()
      .toLowerCase(),
    password: process.env[`TEST_USER_${key}_PASSWORD`] as string,
  }));
  if (new Set(users.map((u) => u.email)).size !== users.length) {
    fail("the test users must have different emails. Nothing was written.");
  }
  return {
    url,
    secretKey: process.env.SUPABASE_SECRET_KEY as string,
    users,
  };
}

async function main() {
  const config = readConfig();
  const supabase = createClient<Database>(config.url, config.secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const HOME_A = "11111111-1111-4111-8111-111111111111";
  const HOME_B = "22222222-2222-4222-8222-222222222222";
  const fixedHouseholds = [HOME_A, HOME_B];

  // 1. Read-only checks. Nothing is written until every check has passed.
  const existing = new Map<string, { id: string; marked: boolean }>();
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) fail(`cannot list accounts (${error.message}).`);
    for (const u of data.users) {
      if (u.email) {
        existing.set(u.email.toLowerCase(), {
          id: u.id,
          marked: u.app_metadata?.[TEST_MARKER] === true,
        });
      }
    }
    if (data.users.length < 200) break;
  }

  const found = config.users.flatMap((u) => {
    const account = existing.get(u.email);
    return account ? [{ key: u.key, ...account }] : [];
  });
  const testIds = new Set(found.map((f) => f.id));

  const memberships: { household_id: string; user_id: string | null }[] = [];
  if (found.length > 0) {
    const { data, error } = await supabase
      .from("household_members")
      .select("household_id, user_id")
      .in("user_id", [...testIds]);
    if (error) fail(`cannot read memberships (${error.message}).`);
    memberships.push(...(data ?? []));
  }

  // An existing account without the marker is accepted only if it is in no Nest
  // or only in the two fixed test Nests.
  for (const f of found) {
    if (f.marked) continue;
    const outside = memberships.some(
      (m) => m.user_id === f.id && !fixedHouseholds.includes(m.household_id),
    );
    if (outside) {
      fail(
        `test user ${f.key} is not marked as a test account. Nothing was written.`,
      );
    }
  }

  // A Nest other than the fixed ones is deleted only if every account in it
  // is a test user.
  const otherHouseholds = [
    ...new Set(
      memberships
        .map((m) => m.household_id)
        .filter((id) => !fixedHouseholds.includes(id)),
    ),
  ];
  if (otherHouseholds.length > 0) {
    const { data, error } = await supabase
      .from("household_members")
      .select("user_id")
      .in("household_id", otherHouseholds)
      .not("user_id", "is", null);
    if (error) fail(`cannot read memberships (${error.message}).`);
    if ((data ?? []).some((m) => !m.user_id || !testIds.has(m.user_id))) {
      fail(
        "a test user belongs to a Nest with other accounts. Nothing was written.",
      );
    }
  }

  // The account of D is deleted and created again when it has consents: only
  // if it is already marked as a test account.
  const foundD = found.find((f) => f.key === OPTIONAL_USER_KEY);
  let dHasConsents = false;
  if (foundD) {
    const { data, error } = await supabase
      .from("consent_records")
      .select("id")
      .eq("user_id", foundD.id)
      .limit(1);
    if (error) fail(`cannot read consents (${error.message}).`);
    dHasConsents = (data ?? []).length > 0;
    if (dHasConsents && !foundD.marked) {
      fail(
        `test user ${OPTIONAL_USER_KEY} has consents and is not marked as a test account. Nothing was written.`,
      );
    }
  }

  // 2. Accounts: create or update, confirmed, marked, with the given password.
  const ids = {} as Record<TestUserKey, string>;
  for (const u of config.users) {
    const attributes = {
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: { full_name: FULL_NAMES[u.key] },
      app_metadata: { [TEST_MARKER]: true },
    };
    const known = existing.get(u.email);
    if (known) {
      const { error } = await supabase.auth.admin.updateUserById(
        known.id,
        attributes,
      );
      if (error) fail(`cannot update test user ${u.key} (${error.message}).`);
      // The profile name is written by a trigger only at creation.
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ display_name: FULL_NAMES[u.key] })
        .eq("id", known.id);
      if (profileError) {
        fail(
          `cannot update profile of test user ${u.key} (${profileError.message}).`,
        );
      }
      ids[u.key] = known.id;
    } else {
      const { data, error } = await supabase.auth.admin.createUser(attributes);
      if (error || !data.user) {
        return fail(
          `cannot create test user ${u.key} (${error?.message ?? "no user"}).`,
        );
      }
      ids[u.key] = data.user.id;
    }
  }

  // 3. Start clean: delete the two fixed Nests and the checked Nests of the
  // test users (members and invitations go with them by cascade). Deleting the
  // Nest directly avoids the household_members_after_delete trigger.
  {
    const { error } = await supabase
      .from("households")
      .delete()
      .in("id", [...fixedHouseholds, ...otherHouseholds]);
    if (error) fail(`cannot remove old test Nests (${error.message}).`);
  }

  // 4. Nests, with the same ids and order as supabase/seed.sql.
  const now = Date.now();
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const thirtyDays = 30 * DAY_MS;
  // Both Nests have the starter list of page #30 already completed, as in
  // supabase/seed.sql, so the page tests of the normal state never see it.
  const starterListCompletedAt = ago(29 * DAY_MS);
  {
    const { error } = await supabase.from("households").insert([
      {
        id: HOME_A,
        name: "Casa D'Angelo",
        household_type: "family_with_children",
        created_at: ago(thirtyDays),
        starter_list_completed_at: starterListCompletedAt,
      },
      {
        id: HOME_B,
        name: "Casa Bianchi",
        household_type: "family_with_children",
        created_at: ago(thirtyDays),
        starter_list_completed_at: starterListCompletedAt,
      },
    ]);
    if (error) fail(`cannot create Nests (${error.message}).`);
  }

  // 5. Members, created_at one minute apart.
  type Member = Database["public"]["Tables"]["household_members"]["Insert"];
  const at = (minutes: number) => ago(thirtyDays - minutes * MINUTE_MS);
  const base = {
    birth_date: null,
    user_id: null,
    is_admin: false,
    joined_at: null,
  };
  const members: Member[] = [
    {
      ...base,
      id: "a1000000-0000-4000-8000-000000000001",
      household_id: HOME_A,
      kind: "adult",
      name: "Marco",
      color: "pomodoro",
      user_id: ids.A,
      is_admin: true,
      joined_at: ago(thirtyDays),
      created_at: at(0),
    },
    {
      ...base,
      id: "a1000000-0000-4000-8000-000000000002",
      household_id: HOME_A,
      kind: "adult",
      name: "Laura",
      color: "glicine",
      created_at: at(1),
    },
    {
      ...base,
      id: "a1000000-0000-4000-8000-000000000003",
      household_id: HOME_A,
      kind: "child",
      name: "Sofia",
      color: "salvia",
      birth_date: "2016-12-14",
      created_at: at(2),
    },
    {
      ...base,
      id: "a1000000-0000-4000-8000-000000000004",
      household_id: HOME_A,
      kind: "child",
      name: "Tommaso",
      color: "cobalto",
      birth_date: "2020-04-02",
      created_at: at(3),
    },
    {
      ...base,
      id: "a1000000-0000-4000-8000-000000000005",
      household_id: HOME_A,
      kind: "pet",
      name: "Biscotto",
      color: "zafferano",
      created_at: at(4),
    },
    {
      ...base,
      id: "b1000000-0000-4000-8000-000000000001",
      household_id: HOME_B,
      kind: "adult",
      name: "Giulia",
      color: "cobalto",
      user_id: ids.B,
      is_admin: true,
      joined_at: ago(thirtyDays),
      created_at: at(0),
    },
    {
      ...base,
      id: "b1000000-0000-4000-8000-000000000002",
      household_id: HOME_B,
      kind: "adult",
      name: "Paolo",
      color: "salvia",
      user_id: ids.B2,
      joined_at: ago(20 * DAY_MS),
      created_at: at(1),
    },
    {
      ...base,
      id: "b1000000-0000-4000-8000-000000000003",
      household_id: HOME_B,
      kind: "child",
      name: "Leo",
      color: "zafferano",
      birth_date: "2019-09-05",
      created_at: at(2),
    },
    {
      ...base,
      id: "b1000000-0000-4000-8000-000000000004",
      household_id: HOME_B,
      kind: "adult",
      name: "Anna",
      color: "pomodoro",
      created_at: at(3),
    },
  ];
  {
    const { error } = await supabase.from("household_members").insert(members);
    if (error) fail(`cannot create members (${error.message}).`);
  }

  // 6. Invitations through the admin client (the trigger skips the
  // administrator check for it). Laura's is valid, Anna's is pending but expired.
  {
    const { error } = await supabase.from("invitations").insert([
      {
        id: "a2000000-0000-4000-8000-000000000001",
        household_id: HOME_A,
        member_id: "a1000000-0000-4000-8000-000000000002",
        invited_by_member_id: "a1000000-0000-4000-8000-000000000001",
        status: "pending",
        created_at: ago(DAY_MS),
        expires_at: new Date(now + 6 * DAY_MS).toISOString(),
      },
      {
        id: "b2000000-0000-4000-8000-000000000001",
        household_id: HOME_B,
        member_id: "b1000000-0000-4000-8000-000000000004",
        invited_by_member_id: "b1000000-0000-4000-8000-000000000001",
        status: "pending",
        created_at: ago(10 * DAY_MS),
        expires_at: new Date(now - 3 * DAY_MS).toISOString(),
      },
    ]);
    if (error) fail(`cannot create invitations (${error.message}).`);
  }

  // 7. D without consents: its account goes (its consents with it, by
  // cascade) and comes back empty. It is in no Nest (step 3).
  const userD = config.users.find((u) => u.key === OPTIONAL_USER_KEY);
  if (userD && dHasConsents) {
    const { error } = await supabase.auth.admin.deleteUser(
      ids[OPTIONAL_USER_KEY],
    );
    if (error) {
      fail(`cannot reset test user ${OPTIONAL_USER_KEY} (${error.message}).`);
    }
    const { data, error: createError } = await supabase.auth.admin.createUser({
      email: userD.email,
      password: userD.password,
      email_confirm: true,
      user_metadata: { full_name: FULL_NAMES[OPTIONAL_USER_KEY] },
      app_metadata: { [TEST_MARKER]: true },
    });
    if (createError || !data.user) {
      return fail(
        `cannot create test user ${OPTIONAL_USER_KEY} (${createError?.message ?? "no user"}).`,
      );
    }
    ids[OPTIONAL_USER_KEY] = data.user.id;
  }

  // 8. The two required consents of A, B, B2 and C, as
  // accept_required_consents() writes them: granted, source signup, with the
  // versions in force (null while none is published), given 30 days ago. Only
  // for an account that misses one: consents are append only, so a second run
  // writes nothing.
  {
    const { data: versions, error: versionsError } =
      await supabase.rpc("get_legal_versions");
    if (versionsError) {
      fail(`cannot read the legal versions (${versionsError.message}).`);
    }
    const versionOf = (document: "terms" | "privacy") =>
      (versions ?? []).find((v) => v.document === document)?.version_id ?? null;

    const consentUserIds = USERS_WITH_CONSENTS.map((k) => ids[k]);
    const { data: given, error: givenError } = await supabase
      .from("consent_records")
      .select("user_id, kind")
      .in("user_id", consentUserIds)
      .in("kind", ["terms_and_privacy", "adult"]);
    if (givenError) fail(`cannot read consents (${givenError.message}).`);

    type Consent = Database["public"]["Tables"]["consent_records"]["Insert"];
    const missing: Consent[] = consentUserIds
      .filter(
        (id) =>
          !(given ?? []).some(
            (c) => c.user_id === id && c.kind === "terms_and_privacy",
          ) ||
          !(given ?? []).some((c) => c.user_id === id && c.kind === "adult"),
      )
      .flatMap((id) =>
        (["terms_and_privacy", "adult"] as const).map((kind) => ({
          user_id: id,
          kind,
          granted: true,
          terms_version_id: versionOf("terms"),
          privacy_version_id: versionOf("privacy"),
          source: "signup" as const,
          created_at: ago(thirtyDays),
        })),
      );
    if (missing.length > 0) {
      const { error } = await supabase.from("consent_records").insert(missing);
      if (error) fail(`cannot write consents (${error.message}).`);
    }
  }

  console.log(
    `seed-test-users: done. ${config.users.length} accounts, 2 Nests, 9 members, 2 invitations, required consents for ${USERS_WITH_CONSENTS.length} accounts.`,
  );
}

main().catch((e: unknown) => {
  fail(`unexpected error (${e instanceof Error ? e.name : "unknown"}).`);
});
