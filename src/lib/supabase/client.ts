// First on purpose: it must run before the Supabase library loads (#1107).
import { restoreStorage } from "./blocked-storage";
import {
  createBrowserClient,
  parseCookieHeader,
  serializeCookieHeader,
} from "@supabase/ssr";
import { getPublicEnv } from "@/lib/env";
import { cookieOptionsFor, isSharedDevice } from "@/lib/auth/shared-device";
import { guardedFetch } from "@/lib/supabase/session-guard";
import type { Database } from "@/types/database";

// Runs after every import above: the library has loaded.
restoreStorage();

export function createClient() {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey, {
    // A read refused for the session clears the data of the device (#691).
    global: {
      fetch: typeof window === "undefined" ? undefined : guardedFetch,
    },
    // Same cookies as the default client, with one difference (#553 C2, CA-S6):
    // on a shared phone they are written without an expiry, also when the
    // browser renews the session.
    cookies: {
      getAll() {
        if (typeof document === "undefined") return [];
        return parseCookieHeader(document.cookie);
      },
      setAll(cookiesToSet) {
        const shared = isSharedDevice();
        for (const { name, value, options } of cookiesToSet) {
          document.cookie = serializeCookieHeader(
            name,
            value,
            cookieOptionsFor(options, shared),
          );
        }
      },
    },
  });
}
