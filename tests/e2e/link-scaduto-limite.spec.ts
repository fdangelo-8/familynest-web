import { createRequire } from "node:module";
import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
} from "@playwright/test";
import { NextRequest } from "next/server";
import {
  LINK_ADDRESS_COOKIE_NAME,
  encodeLinkAddress,
  type LinkAddressKind,
} from "../../src/lib/auth/link-address-cookie";
import { INVITE_COOKIE_NAME } from "../../src/lib/invitations";
import {
  createPasswordUser,
  expectMailCount,
  keysConfigured,
  keysSkipReason,
  mailpitReachable,
  mailpitSkipReason,
  newAddress,
  newClientIp,
  waitForMails,
  type PasswordUser,
} from "../fixtures/accesso-password";
import { setInviteCookie } from "../fixtures/invito-ingresso";
import { withInviteNest } from "../fixtures/invito";

// #1087, part A: at most 5 requests of a new link per IP in 10 minutes on
// `POST /accesso/link-scaduto/richiesta` (CA-1 … CA-9, CA-14). CA-10 … CA-13
// are in supabase/tests/link_request_attempts.test.sql. Every test acts as
// clients of its own, so no count is shared between tests.

test.use({ locale: "it-IT" });

const ROUTE = "/accesso/link-scaduto/richiesta";
const LIMIT = 5;

async function needStack() {
  test.skip(!keysConfigured(), keysSkipReason);
  test.skip(!(await mailpitReachable()), mailpitSkipReason);
}

async function remember(
  request: APIRequestContext,
  origin: string,
  kind: LinkAddressKind,
  email: string,
) {
  const response = await request.post("/accesso/indirizzo", {
    headers: { Origin: origin },
    data: { kind, email },
  });
  expect(response.status()).toBe(204);
}

const ask = (
  request: APIRequestContext,
  origin: string,
  ip: string,
  tipo = "password",
) =>
  request.post(ROUTE, {
    headers: { Origin: origin, "x-forwarded-for": ip },
    data: { tipo },
  });

/** Uses up the limit of `ip` with addresses nobody has: no mail leaves. */
async function exhaust(request: APIRequestContext, origin: string, ip: string) {
  for (let i = 0; i < LIMIT; i += 1) {
    await remember(request, origin, "password", newAddress("limite"));
    expect((await ask(request, origin, ip)).status()).toBe(200);
  }
}

async function users(count: number): Promise<PasswordUser[]> {
  const list: PasswordUser[] = [];
  for (let i = 0; i < count; i += 1) list.push(await createPasswordUser());
  return list;
}

/** What the person can see of an answer: status, body and the two headers. */
async function shape(response: APIResponse) {
  return {
    status: response.status(),
    body: await response.text(),
    cacheControl: response.headers()["cache-control"],
    addressCookie: response
      .headersArray()
      .filter(
        ({ name, value }) =>
          name.toLowerCase() === "set-cookie" &&
          value.startsWith(`${LINK_ADDRESS_COOKIE_NAME}=`),
      )
      .map(({ value }) => value),
  };
}

test("CA-1, CA-2, CA-3, CA-5, CA-9, CA-14: cinque mail per IP, poi la stessa risposta senza mail", async ({
  request,
  baseURL,
}) => {
  await needStack();
  test.slow();
  const origin = new URL(baseURL!).origin;
  const ip = newClientIp();
  const otherIp = newClientIp();
  const list = await users(LIMIT + 2);
  const over = list[LIMIT]!;
  const other = list[LIMIT + 1]!;
  try {
    for (const user of list.slice(0, LIMIT)) {
      await remember(request, origin, "password", user.email);
      expect((await ask(request, origin, ip)).status()).toBe(200);
      await waitForMails(user.email);
    }
    await remember(request, origin, "password", over.email);
    const limited = await ask(request, origin, ip);
    await remember(request, origin, "password", other.email);
    const fine = await ask(request, origin, otherIp);
    await waitForMails(other.email);
    // Nothing is waiting to arrive: five seconds, then the box is still empty.
    await new Promise((resolve) => setTimeout(resolve, 5000));
    await expectMailCount(over.email, 0);

    const seen = await shape(limited);
    expect(seen).toEqual(await shape(fine));
    expect(seen.status).toBe(200);
    expect(seen.body).toBe("");
    expect(seen.cacheControl).toBe("no-store");
    expect(seen.addressCookie).toHaveLength(1);
    const [cookie] = seen.addressCookie;
    expect(cookie).toMatch(new RegExp(`^${LINK_ADDRESS_COOKIE_NAME}=;`));
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Expires=Thu, 01 Jan 1970");
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).not.toMatch(/Max-Age/i);
    for (const response of [limited, fine]) {
      const headers = JSON.stringify(response.headersArray());
      expect(headers).not.toContain("2001:db8");
    }
  } finally {
    for (const user of list) await user.remove();
  }
});

test("CA-4: oltre il limite la pagina dice «Richiesta mandata», senza errori", async ({
  page,
  baseURL,
}) => {
  await needStack();
  const origin = new URL(baseURL!).origin;
  const ip = newClientIp();
  const user = await createPasswordUser({ confirmed: false });
  const control = await createPasswordUser({ confirmed: false });
  try {
    await exhaust(page.request, origin, ip);
    await remember(page.request, origin, "conferma", user.email);
    await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
    await page.goto("/accesso/link-scaduto?tipo=conferma");
    const main = page.getByRole("main");
    const sent = page.getByRole("button", {
      name: "Richiesta mandata",
      exact: true,
    });
    await expect(async () => {
      await page
        .getByRole("button", { name: "Mandami un link nuovo", exact: true })
        .click({ timeout: 1000 });
      await expect(sent).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 15_000 });
    await expect(main.getByRole("status")).toHaveText(
      "Richiesta mandata. Se l'indirizzo è giusto, il link nuovo arriva tra poco.",
    );
    await expect(main.getByRole("alert")).toHaveCount(0);
    // Positive control: the same request from a client under the limit, made
    // after the click, does deliver. Once its mail is in the box, the mail of
    // the click would be there too if the limit had not stopped it.
    await remember(page.request, origin, "conferma", control.email);
    const free = await ask(page.request, origin, newClientIp(), "conferma");
    expect(free.status()).toBe(200);
    await waitForMails(control.email);
    await expectMailCount(user.email, 0);
  } finally {
    await user.remove();
    await control.remove();
  }
});

test("CA-6: 409, 400 e 403 non sono contate", async ({ request, baseURL }) => {
  await needStack();
  test.slow();
  const origin = new URL(baseURL!).origin;
  const ip = newClientIp();
  const list = await users(LIMIT);
  try {
    for (let i = 0; i < 3; i += 1) {
      expect((await ask(request, origin, ip)).status()).toBe(409);
    }
    expect((await ask(request, origin, ip, "altro")).status()).toBe(400);
    expect((await ask(request, "https://esempio.test", ip)).status()).toBe(403);
    for (const user of list) {
      await remember(request, origin, "password", user.email);
      expect((await ask(request, origin, ip)).status()).toBe(200);
      await waitForMails(user.email);
    }
  } finally {
    for (const user of list) await user.remove();
  }
});

test("CA-7: l'invito non è contato né fermato dal limite", async ({
  page,
  baseURL,
}) => {
  await needStack();
  const origin = new URL(baseURL!).origin;
  const ip = newClientIp();
  await exhaust(page.request, origin, ip);
  await withInviteNest(async (nest) => {
    const invite = await nest.invite(await nest.addAdult("Giulia"), "expired");
    await setInviteCookie(page, baseURL!, invite.token);
    const response = await ask(page.request, origin, ip, "invito");
    expect(response.status()).toBe(200);
    const { data, error } = await nest.user.admin
      .from("notifications")
      .select("recipient_member_id")
      .eq("kind", "invitation_link_requested")
      .eq("household_id", nest.householdId);
    expect(error).toBeNull();
    expect(data).toEqual([{ recipient_member_id: nest.adminMemberId }]);
  });
});

// The route itself, run in Node with the two database clients replaced: no
// server and no database (CA-8, CA-9 and the source of the IP).

type Answer = { data: unknown; error: unknown };

async function callRoute(
  answer: () => Answer,
  headers: Record<string, string>,
  onVercel = false,
  tipo = "password",
) {
  const load = createRequire(__filename);
  const asked: unknown[] = [];
  const mails: string[] = [];
  const invites: string[] = [];
  const stubs: Array<[string, object]> = [
    ["server-only", {}],
    [
      "../../src/lib/supabase/admin",
      {
        createAdminClient: () => ({
          rpc: async (name: string, args: unknown) => {
            asked.push([name, args]);
            return answer();
          },
        }),
      },
    ],
    [
      "../../src/lib/supabase/server",
      {
        createClient: async () => ({
          rpc: async (name: string) => {
            invites.push(name);
            return { error: null };
          },
          auth: {
            resetPasswordForEmail: async () => {
              mails.push("password");
              return { error: null };
            },
            resend: async () => {
              mails.push("conferma");
              return { error: null };
            },
          },
        }),
      },
    ],
  ];
  const paths = stubs.map(([id]) => load.resolve(id));
  const fresh = [
    load.resolve("../../src/lib/auth/link-request-limit"),
    load.resolve(
      "../../src/app/(pubblico)/accesso/link-scaduto/richiesta/route",
    ),
  ];
  const before = [...paths, ...fresh].map(
    (path) => [path, load.cache[path]] as const,
  );
  const vercel = process.env.VERCEL;
  try {
    if (onVercel) process.env.VERCEL = "1";
    else delete process.env.VERCEL;
    for (const path of fresh) delete load.cache[path];
    stubs.forEach(([, exports], index) => {
      const path = paths[index]!;
      load.cache[path] = {
        id: path,
        filename: path,
        loaded: true,
        exports,
      } as unknown as NodeJS.Module;
    });
    const route = load(fresh[1]!) as {
      POST: (request: NextRequest) => Promise<Response>;
    };
    const cookie = encodeURIComponent(
      encodeLinkAddress("password", "a@example.test"),
    );
    const response = await route.POST(
      new NextRequest(`http://localhost:3000${ROUTE}`, {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          cookie: `${LINK_ADDRESS_COOKIE_NAME}=${cookie}; ${INVITE_COOKIE_NAME}=${"a".repeat(64)}`,
          ...headers,
        },
        body: JSON.stringify({ tipo }),
      }),
    );
    return { response, asked, mails, invites };
  } finally {
    if (vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = vercel;
    for (const [path, module_] of before) {
      if (module_) load.cache[path] = module_;
      else delete load.cache[path];
    }
  }
}

const failures: Array<[string, () => Answer]> = [
  [
    "la funzione risponde con un errore",
    () => ({ data: null, error: { code: "55000" } }),
  ],
  [
    "il database non risponde",
    () => {
      throw new TypeError("fetch failed");
    },
  ],
  ["la risposta non è un sì o un no", () => ({ data: null, error: null })],
];

for (const [title, answer] of failures) {
  test(`CA-8, CA-9: se ${title}, 500 senza mail e il cookie resta`, async () => {
    const { response, mails } = await callRoute(answer, {
      "x-forwarded-for": "203.0.113.7",
    });
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(mails).toEqual([]);
    expect(await response.text()).toBe("");
    expect(JSON.stringify([...response.headers])).not.toContain("203.0.113.7");
  });
}

const sources: Array<[string, boolean, Record<string, string>, string]> = [
  [
    "su Vercel conta l'IP della piattaforma, non quello scritto dal browser",
    true,
    {
      "x-real-ip": "203.0.113.7",
      "x-forwarded-for": "198.51.100.99, 203.0.113.7",
    },
    "203.0.113.7",
  ],
  [
    "su Vercel senza l'IP della piattaforma usa la chiave comune",
    true,
    { "x-forwarded-for": "198.51.100.99" },
    "",
  ],
  [
    "fuori da Vercel conta la prima voce di x-forwarded-for",
    false,
    {
      "x-forwarded-for": " 198.51.100.20 , 203.0.113.7",
      "x-real-ip": "203.0.113.9",
    },
    "198.51.100.20",
  ],
  ["senza alcun IP usa la chiave comune", false, {}, ""],
];

for (const [title, onVercel, headers, expected] of sources) {
  test(`IP contato: ${title}`, async () => {
    const { response, asked, mails } = await callRoute(
      () => ({ data: true, error: null }),
      headers,
      onVercel,
    );
    expect(response.status).toBe(200);
    expect(mails).toEqual(["password"]);
    expect(asked).toEqual([
      ["consume_link_request_slot", { p_client_ip: expected }],
    ]);
  });
}

test("CA-7: la richiesta dell'invito non consuma il limite", async () => {
  const { response, asked, mails, invites } = await callRoute(
    () => ({ data: false, error: null }),
    { "x-forwarded-for": "203.0.113.7" },
    false,
    "invito",
  );
  expect(response.status).toBe(200);
  expect(asked).toEqual([]);
  expect(invites).toEqual(["request_invitation_link"]);
  expect(mails).toEqual([]);
});

// The answer does not depend on the client: nothing of the IP, nor anything
// computed from it, can be in it.
for (const [title, allowed] of [
  ["ammessa", true],
  ["oltre il limite", false],
] as const) {
  test(`CA-9: se la richiesta è ${title}, la risposta non porta l'IP`, async () => {
    const seen = [];
    for (const ip of ["203.0.113.7", "198.51.100.20"]) {
      const { response, mails } = await callRoute(
        () => ({ data: allowed, error: null }),
        { "x-forwarded-for": ip },
      );
      expect(mails).toEqual(allowed ? ["password"] : []);
      const answer = {
        status: response.status,
        headers: [...response.headers],
        body: await response.text(),
      };
      expect(JSON.stringify(answer)).not.toContain(ip);
      seen.push(answer);
    }
    expect(seen[0]!.status).toBe(200);
    expect(seen[0]).toEqual(seen[1]);
  });
}
