import { expect, test } from "@playwright/test";
import { NextRequest } from "next/server";
import { proxy } from "../../src/proxy";
import { createClient } from "../../src/lib/supabase/client";
import { createPasswordUser } from "../fixtures/accesso-password";
import { originOf, tokenFor } from "../fixtures/conferma-link";
import {
  createThrowawayUser,
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #888, CA-S6 (#553): with `fn-telefono-condiviso=1` the cookies of the session
// have no expiry. The real code is used: the browser client of the app, run in
// Node with a cookie jar in place of `document`, and `proxy.ts`, which renews
// the session on the server. Without the cookie the same cookies have a
// lifetime. (The server client reads `cookies()` of a request: it uses the same
// `cookieOptionsFor` and is not run here.)

test.skip(!throwawayConfigured(), throwawaySkipReason);

const SESSION = /^sb-.+-auth-token(\.\d+)?$/;

type Written = { name: string; value: string; lifetime: boolean };

/** Signs in with the real browser client, with a fake `document`. */
async function signInWithBrowserClient(
  email: string,
  password: string,
  shared: boolean,
): Promise<Written[]> {
  const g = globalThis as Record<string, unknown>;
  const jar = new Map<string, string>();
  const written: Written[] = [];
  if (shared) jar.set("fn-telefono-condiviso", "1");
  const fakeDocument = {
    get cookie() {
      return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    },
    set cookie(line: string) {
      const [first, ...attributes] = line.split(";").map((part) => part.trim());
      const pair = first ?? "";
      const index = pair.indexOf("=");
      const name = pair.slice(0, index);
      const value = decodeURIComponent(pair.slice(index + 1));
      const lifetime = attributes.some((attribute) =>
        /^(max-age|expires)=/i.test(attribute),
      );
      const deleted = attributes.some((attribute) =>
        /^max-age=0$/i.test(attribute),
      );
      if (deleted || value === "") jar.delete(name);
      else jar.set(name, value);
      written.push({ name, value, lifetime });
    },
  };
  const fakeWindow = {
    document: fakeDocument,
    addEventListener() {},
    removeEventListener() {},
    location: {
      href: "http://localhost:3000/accesso",
      origin: "http://localhost:3000",
    },
  };
  const original = {
    window: Object.getOwnPropertyDescriptor(g, "window"),
    document: Object.getOwnPropertyDescriptor(g, "document"),
  };
  Object.defineProperty(g, "window", { value: fakeWindow, configurable: true });
  Object.defineProperty(g, "document", {
    value: fakeDocument,
    configurable: true,
  });
  try {
    const client = createClient();
    const { error } = await client.auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    await client.auth.getSession();
    await client.auth.stopAutoRefresh();
  } finally {
    for (const key of ["window", "document"] as const) {
      if (original[key]) Object.defineProperty(g, key, original[key]!);
      else delete g[key];
    }
  }
  return written.filter((cookie) => SESSION.test(cookie.name));
}

/** The session cookie with `expires_at` in the past, so the proxy renews it. */
function expiredSessionCookie(written: Written[]) {
  const last = new Map(written.map((cookie) => [cookie.name, cookie.value]));
  const names = [...last.keys()].sort();
  const joined = names.map((name) => last.get(name)).join("");
  const raw = joined.startsWith("base64-")
    ? Buffer.from(joined.slice("base64-".length), "base64url").toString()
    : joined;
  const session = JSON.parse(raw) as Record<string, unknown>;
  session.expires_at = 1;
  return {
    name: (names[0] ?? "").replace(/\.\d+$/, ""),
    value:
      "base64-" +
      Buffer.from(JSON.stringify(session), "utf8").toString("base64url"),
  };
}

async function proxyRenewal(written: Written[], shared: boolean) {
  const cookie = expiredSessionCookie(written);
  const header = [
    `${cookie.name}=${cookie.value}`,
    ...(shared ? ["fn-telefono-condiviso=1"] : []),
  ].join("; ");
  const request = new NextRequest("http://localhost:3000/oggi", {
    headers: { cookie: header },
  });
  const response = await proxy(request);
  return response.cookies.getAll().filter((c) => SESSION.test(c.name));
}

// The cookie that marks a session born from the recovery link (900 s on a
// personal phone) is also a cookie «del percorso»: on a shared phone it has no
// expiry either (CA-S6). Real route `POST /auth/recupero`, with a valid token
// made with the administrative key (no mail), answered with a 303 whose
// `Set-Cookie` lines are read as they are.
const RECOVERY_COOKIE_NAME = "familynest_recupero";

for (const shared of [true, false]) {
  test(`CA-2 (S6): cookie di recupero ${shared ? "senza" : "con"} scadenza ${shared ? "sul telefono condiviso" : "su un telefono personale"}`, async ({
    browser,
    baseURL,
  }) => {
    const user = await createPasswordUser({ name: "Carla" });
    try {
      const token = await tokenFor(user.email, "recovery");
      const context = await browser.newContext({ baseURL });
      try {
        if (shared) {
          await context.addCookies([
            {
              name: "fn-telefono-condiviso",
              value: "1",
              url: baseURL as string,
            },
          ]);
        }
        const response = await context.request.post("/auth/recupero", {
          form: { token_hash: token, type: "recovery" },
          headers: { Origin: originOf(baseURL) },
          maxRedirects: 0,
        });
        expect(response.status()).toBe(303);
        expect(response.headers()["location"]).toMatch(
          /\/accesso\/nuova-password$/,
        );
        const line = response
          .headersArray()
          .filter((header) => header.name.toLowerCase() === "set-cookie")
          .map((header) => header.value)
          .find((value) => value.startsWith(`${RECOVERY_COOKIE_NAME}=`));
        expect(line, "cookie di recupero scritto").toBeDefined();
        // Still protected, whatever the device.
        expect(line).toMatch(/;\s*HttpOnly/i);
        expect(line).toMatch(/;\s*SameSite=Lax/i);
        const lifetime = /;\s*(max-age|expires)=/i.test(line ?? "");
        expect(lifetime, line).toBe(!shared);
        if (!shared) expect(line).toMatch(/;\s*Max-Age=900/i);
      } finally {
        await context.close();
      }
    } finally {
      await user.remove();
    }
  });
}

for (const shared of [true, false]) {
  test(`CA-2 (S6): ${shared ? "con" : "senza"} il cookie del telefono condiviso: client del browser e proxy`, async () => {
    const user = await createThrowawayUser("Carla");
    try {
      const password = `Pw-${crypto.randomUUID()}`;
      const { error } = await user.admin.auth.admin.updateUserById(user.id, {
        password,
      });
      expect(error).toBeNull();

      // 1. The browser client writes the session at sign-in.
      const written = await signInWithBrowserClient(
        user.email,
        password,
        shared,
      );
      expect(written.length).toBeGreaterThan(0);
      for (const cookie of written) {
        expect(cookie.lifetime, `${cookie.name} dal client del browser`).toBe(
          !shared,
        );
      }

      // 2. The proxy renews the expired session and writes it again.
      const renewed = await proxyRenewal(written, shared);
      expect(renewed.length).toBeGreaterThan(0);
      for (const cookie of renewed) {
        const lifetime =
          cookie.maxAge !== undefined || cookie.expires !== undefined;
        expect(lifetime, `${cookie.name} da proxy.ts`).toBe(!shared);
      }
    } finally {
      await user.remove();
    }
  });
}
