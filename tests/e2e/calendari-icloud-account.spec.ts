import { createCipheriv, randomBytes } from "node:crypto";
import {
  ICLOUD,
  at,
  expect,
  h1,
  needsFake,
  openCalendars,
  test,
  tomorrow,
  watchBodies,
  withLinker,
  type Linker,
} from "../fixtures/calendari-collegati";

// iCloud accounts on the server (#1228, parts of #36 that need no page of
// iCloud): the synchronisation, «Da ricollegare», the revocation without calls
// to Apple, and no password in what comes back. The account is linked here as
// the route of #36 will do it (`save_calendar_account`), because that route
// does not exist yet.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 120_000 });

const PRINCIPAL = "/100200300/principal/";

const SECRETS = [
  ICLOUD.appPassword,
  "abcdefghijklmnop",
  ICLOUD.appPassword.toUpperCase(),
  Buffer.from(`${ICLOUD.email}:${ICLOUD.appPassword}`).toString("base64"),
];

// The same format as `encryptCredentials` (server only, it cannot be imported):
// `v<version>:` + base64url of iv (12) + tag (16) + encrypted bytes.
function encrypt(plain: string): string {
  const version = process.env.CALENDAR_ENCRYPTION_KEY_VERSION || "1";
  const key = Buffer.from(process.env.CALENDAR_ENCRYPTION_KEY ?? "", "base64");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  cipher.setAAD(
    Buffer.from(`familynest:calendar-credentials:v${version}`, "utf8"),
  );
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v${version}:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")}`;
}

const calendars = () => {
  const day = tomorrow();
  const events: Record<string, Parameters<Linker["provide"]>[2]> = {
    casa: [
      {
        id: "cena",
        title: "Cena con Anna",
        startsAt: at(day, 20),
        endsAt: at(day, 22),
        description: "Portare il dolce",
        attendees: [{ email: "anna@example.test" }],
      },
    ],
    spesa: [
      {
        id: "latte",
        title: "Comprare il latte",
        startsAt: at(day, 9),
        endsAt: at(day, 10),
      },
    ],
  };
  return ICLOUD.calendars.map((calendar) => ({
    ...calendar,
    events: events[calendar.id],
  }));
};

/** Prepares the fake iCloud of U and saves the account; returns its id. */
async function linkICloud(u: Linker): Promise<string> {
  await u.fake.setup({
    userId: u.user.id,
    ...ICLOUD,
    calendars: calendars(),
  });
  const { data, error } = await u.user.admin.rpc("save_calendar_account", {
    p_user_id: u.user.id,
    p_provider: "icloud",
    p_provider_account_id: PRINCIPAL,
    p_email: ICLOUD.email,
    // The credential of the fake: mail, app password, user of the test.
    p_credentials_ciphertext: encrypt(
      [ICLOUD.email, ICLOUD.appPassword, u.user.id].join("\n"),
    ),
    p_is_fake: true,
  });
  if (error) throw new Error("Account iCloud di prova non salvato");
  return (data as Array<{ account_id: string }>)[0]!.account_id;
}

const fail = (u: Linker, failure: Record<string, unknown>) =>
  u.fake.fail({
    userId: u.user.id,
    provider: "icloud",
    email: ICLOUD.email,
    ...failure,
  });

test("CA-20 (parte server): la sincronizzazione legge l'account iCloud, senza Promemoria, note né password nelle risposte", async ({
  baseURL,
}) => {
  needsFake();
  await withLinker(baseURL, async (u) => {
    await linkICloud(u);

    const answer = await u.fake.sync(u.user.id);
    expect(answer.results).toEqual(["ok"]);

    const [account] = await u.accounts();
    expect(account?.status).toBe("active");
    expect(account?.last_synced_at).not.toBeNull();
    for (const secret of [...SECRETS, ICLOUD.email]) {
      expect(account?.credentials_ciphertext).not.toContain(secret);
    }

    const rows = await u.calendars();
    expect(rows.map((c) => [c.name, c.is_enabled]).sort()).toEqual([
      ["Casa", true],
      ["Condiviso da Anna", false],
      ["Famiglia", false],
    ]);

    const events = await u.events();
    expect(events.map((e) => e.title)).toEqual(["Cena con Anna"]);
    const written = JSON.stringify(events);
    expect(written).not.toContain("Portare il dolce");
    expect(written).not.toContain("anna@example.test");

    const log = await u.fake.log(u.user.id);
    const back = JSON.stringify([answer, log]);
    for (const secret of SECRETS) expect(back).not.toContain(secret);
    expect(log.filter((entry) => entry.action !== "login")).toEqual([]);
  });
});

test("CA-24 (parte server): la password rifiutata porta a «Da ricollegare», iCloud che non risponde no", async ({
  baseURL,
}) => {
  needsFake();
  await withLinker(baseURL, async (u) => {
    await linkICloud(u);

    await fail(u, { unreachable: true });
    expect((await u.fake.sync(u.user.id)).results).toEqual(["temporary_error"]);
    expect((await u.accounts())[0]?.status).toBe("temporary_error");

    await fail(u, {
      unreachable: false,
      refuseFrom: new Date(Date.now() - 1_000).toISOString(),
    });
    expect((await u.fake.sync(u.user.id)).results).toEqual(["auth_error"]);
    const [account] = await u.accounts();
    expect(account?.status).toBe("reconnect");
    expect(account?.failing_since).not.toBeNull();

    // Waiting for «Ricollega»: it is not tried again.
    expect((await u.fake.sync(u.user.id)).results).toEqual([]);
  });
});

test("CA-25 (parte server): scollegare cancella l'account senza coda di revoca e senza chiamate ad Apple", async ({
  baseURL,
}) => {
  needsFake();
  await withLinker(baseURL, async (u) => {
    const accountId = await linkICloud(u);
    await u.fake.sync(u.user.id);
    const [account] = await u.accounts();
    const ciphertext = account!.credentials_ciphertext;

    // «Scollega» as the page does it: with the session of U.
    const { error } = await u.user.client
      .from("calendar_accounts")
      .delete()
      .eq("id", accountId);
    expect(error).toBeNull();

    expect(await u.accounts()).toEqual([]);
    expect(await u.calendars()).toEqual([]);
    expect(await u.events()).toEqual([]);
    const queued = await u.user.admin
      .from("calendar_credential_revocations")
      .select("id")
      .eq("credentials_ciphertext", ciphertext);
    expect(queued.data).toEqual([]);

    await u.fake.revocations();
    const log = await u.fake.log(u.user.id);
    expect(log.filter((entry) => entry.action === "revoke")).toEqual([]);
  });
});

test("una riga iCloud in coda di revoca si cancella senza decifrarla né chiamare Apple", async ({
  baseURL,
}) => {
  needsFake();
  await withLinker(baseURL, async (u) => {
    // Cannot be decrypted: whoever tried would keep the row.
    const ciphertext = `v1:${randomBytes(48).toString("base64url")}`;
    const queue = u.user.admin.from("calendar_credential_revocations");
    const { error } = await queue.insert({
      provider: "icloud",
      is_fake: true,
      credentials_ciphertext: ciphertext,
    });
    expect(error).toBeNull();
    try {
      await u.fake.revocations();
      await expect
        .poll(async () => {
          const { data } = await u.user.admin
            .from("calendar_credential_revocations")
            .select("id")
            .eq("credentials_ciphertext", ciphertext);
          return data?.length;
        })
        .toBe(0);
    } finally {
      await u.user.admin
        .from("calendar_credential_revocations")
        .delete()
        .eq("credentials_ciphertext", ciphertext);
    }
  });
});

test("#36 CA-4, CA-8, CA-15: «Collega iCloud» dal foglio porta alla pagina dell'account, senza la password nelle risposte", async ({
  page,
  baseURL,
}) => {
  needsFake();
  await withLinker(baseURL, async (u) => {
    await u.fake.setup({
      userId: u.user.id,
      ...ICLOUD,
      calendars: calendars(),
    });
    await u.signIn(page);
    const bodies = watchBodies(page);

    await openCalendars(page);
    await page
      .getByRole("button", { name: "Collega iCloud", exact: true })
      .click();
    const sheet = page.getByRole("dialog", {
      name: "Collega iCloud",
      exact: true,
    });
    const mail = sheet.getByLabel("Mail del tuo account Apple", {
      exact: true,
    });
    const password = sheet.getByLabel("Password per app", { exact: true });
    await expect(mail).toBeFocused();
    await expect(sheet.locator("input[name]")).toHaveCount(0);

    await mail.fill(` ${ICLOUD.email} `);
    await password.fill("ABCD EFGH IJKL MNOP");
    await sheet
      .getByRole("button", { name: "Collega iCloud", exact: true })
      .click();

    await expect(page).toHaveURL(/\/calendari-collegati\/account\/[0-9a-f-]+$/);
    await expect(h1(page)).toContainText("iCloud di ");
    await expect(
      page.getByText("iCloud collegato. Scegli quali calendari portare qui."),
    ).toBeVisible();

    const received = (await bodies.texts()).join("\n");
    for (const secret of SECRETS) expect(received).not.toContain(secret);
  });
});
