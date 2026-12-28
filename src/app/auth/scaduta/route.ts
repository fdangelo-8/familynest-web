import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { endSessionResponse } from "@/lib/auth/end-session";
import { cookieOptionsFor, isSharedDevice } from "@/lib/auth/shared-device";
import { isSharedSessionExpired } from "@/lib/auth/shared-session-limit";
import { getPublicEnv } from "@/lib/env";

// Where the pages of the app send a session of a shared phone older than 12
// hours (#553 CA-54). A GET, but it only signs out when the server finds the
// session really expired: a link from another site cannot close anything else.
export async function GET(request: NextRequest) {
  const back = NextResponse.redirect(
    new URL("/oggi", request.nextUrl.origin),
    303,
  );
  back.headers.set("Cache-Control", "no-store");
  if (!isSharedDevice(request.cookies)) return back;
  try {
    const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
    const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            request.cookies.set(name, value);
            back.cookies.set(name, value, cookieOptionsFor(options, true));
          }
        },
      },
    });
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data) return back;
    if (!isSharedSessionExpired(data.claims.amr, Date.now())) return back;
  } catch {
    return back;
  }
  return endSessionResponse(request);
}
