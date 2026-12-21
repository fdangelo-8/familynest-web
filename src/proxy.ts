import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptionsFor, isSharedDevice } from "@/lib/auth/shared-device";
import {
  MAINTENANCE_ENV,
  MAINTENANCE_PATH,
  maintenanceFallbackHtml,
  maintenanceSelfOrigin,
  readMaintenance,
  retryAfterSeconds,
} from "@/lib/maintenance";

// 503 for every request while maintenance is on. A page navigation (a GET that
// asks for HTML, not the data of a client-side navigation or a prefetch) gets
// the page `/manutenzione` with the status 503; server actions, route handlers
// and data requests get a bare 503, so the client falls back to loading the
// page. Never cached; `Retry-After` is the time left, at least 60 seconds.
//
// A rewrite cannot carry the 503 (Next keeps the status of the page it
// rewrites to), so the proxy reads the page from the app itself, once, and
// answers with its HTML and the 503. The request for the page carries
// `x-maintenance-render`, which makes the proxy let it through. The address it
// reads from is never taken from the request alone (`maintenanceSelfOrigin`):
// where it cannot be trusted (or the read fails) the answer is a small static
// HTML with the same words and the same 503 (`maintenanceFallbackHtml`).
const MAINTENANCE_RENDER_HEADER = "x-maintenance-render";

async function maintenanceResponse(request: NextRequest, until: Date | null) {
  if (
    request.nextUrl.pathname === MAINTENANCE_PATH &&
    request.headers.has(MAINTENANCE_RENDER_HEADER)
  ) {
    return NextResponse.next();
  }
  const headers = {
    "Retry-After": String(retryAfterSeconds(until)),
    "Cache-Control": "no-store",
  };
  const isPageNavigation =
    (request.method === "GET" || request.method === "HEAD") &&
    (request.headers.get("accept") ?? "").includes("text/html") &&
    !request.headers.has("rsc") &&
    !request.headers.has("next-action");
  if (!isPageNavigation)
    return new NextResponse(null, { status: 503, headers });

  const origin = maintenanceSelfOrigin(request.nextUrl.host, process.env);
  if (origin) {
    try {
      const page = await fetch(`${origin}${MAINTENANCE_PATH}`, {
        headers: { [MAINTENANCE_RENDER_HEADER]: "1" },
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
      });
      if (page.ok) {
        return new NextResponse(request.method === "HEAD" ? null : page.body, {
          status: 503,
          headers: {
            ...headers,
            "Content-Type": "text/html; charset=utf-8",
          },
        });
      }
    } catch {
      // Falls back to the static HTML below.
    }
  }
  return new NextResponse(
    request.method === "HEAD" ? null : maintenanceFallbackHtml(until),
    {
      status: 503,
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    },
  );
}

// Session refresh ONLY (issue #11, decision 5). Server Components cannot write
// cookies, so a refreshed token would be lost and the session with it (Supabase
// rotates refresh tokens). This file runs on Node.js, not on the Edge, and it
// does NOT check access and does NOT redirect: the checks stay on the server in
// the layouts and pages (`requireNest()`, `requireUser()`), see LEZIONI.md.
// Whatever happens here, the request always goes on (the one exception is
// maintenance, below).
export async function proxy(request: NextRequest) {
  // Maintenance (A23 #556 §5): the one case where this file answers by
  // itself. It needs no session, so it comes before everything else.
  const maintenance = readMaintenance(process.env[MAINTENANCE_ENV]);
  if (maintenance.on) {
    return await maintenanceResponse(request, maintenance.until);
  }
  if (request.nextUrl.pathname === MAINTENANCE_PATH) {
    // With maintenance off the page has nothing to say: back to the app.
    return NextResponse.redirect(new URL("/oggi", request.url), 303);
  }

  let response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return response;

  try {
    const supabase = createServerClient(supabaseUrl, publishableKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // The refreshed cookies go to the page being rendered and to the browser.
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          // On a shared phone the session cookies have no expiry (#553 C2).
          const shared = isSharedDevice(request.cookies);
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(
              name,
              value,
              cookieOptionsFor(options, shared),
            ),
          );
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    });
    // Reads the session and, if the access token is expired, refreshes it.
    await supabase.auth.getClaims();
  } catch {
    // A technical error must never block a page.
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except static files and images.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
