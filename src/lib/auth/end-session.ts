import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import {
  clearAppearanceCookie,
  clearPersonCookies,
  clearSessionCookies,
  clearSharedDeviceCookie,
  DELETE_COOKIE_OPTIONS,
} from "./session-cookies";
import { cookieOptionsFor, isSharedDevice } from "./shared-device";

/**
 * The one way out (CA-S7): closes the session of this device and deletes every
 * cookie tied to the person, then goes to /accesso. Used by «Esci»
 * (/auth/signout) and by the time limit of the shared phone (/auth/scaduta).
 */
export async function endSessionResponse(
  request: NextRequest,
): Promise<NextResponse> {
  const response = NextResponse.redirect(
    new URL("/accesso", request.nextUrl.origin),
    303,
  );
  response.headers.set("Cache-Control", "no-store");

  try {
    const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
    const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            if (value) {
              response.cookies.set(
                name,
                value,
                cookieOptionsFor(options, isSharedDevice(request.cookies)),
              );
            } else {
              response.cookies.set(name, "", {
                ...options,
                ...DELETE_COOKIE_OPTIONS,
              });
            }
          }
        },
      },
    });
    // Closes the session of this device only.
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Even if Supabase does not answer, the cookies below are deleted anyway.
  }

  clearSessionCookies(request, response);
  clearAppearanceCookie(response);
  clearPersonCookies(response, request.nextUrl.origin);
  clearSharedDeviceCookie(response);
  return response;
}
