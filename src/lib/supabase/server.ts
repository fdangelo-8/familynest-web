import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cookieOptionsFor, isSharedDevice } from "@/lib/auth/shared-device";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

export async function createClient() {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          // On a shared phone the session cookies have no expiry (#553 C2).
          const shared = isSharedDevice(cookieStore);
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, cookieOptionsFor(options, shared)),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
        }
      },
    },
  });
}
