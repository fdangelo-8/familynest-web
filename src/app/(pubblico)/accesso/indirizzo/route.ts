import { NextResponse, type NextRequest } from "next/server";
import {
  LINK_ADDRESS_COOKIE_NAME,
  clearLinkAddressCookie,
  encodeLinkAddress,
  linkAddressCookieOptions,
} from "@/lib/auth/link-address-cookie";
import { isSameOriginPost } from "@/lib/auth/same-origin-post";
import { cookieOptionsFor, isSharedDevice } from "@/lib/auth/shared-device";

// The address a mail link was asked for, remembered in an HttpOnly cookie so
// that «link scaduto» can send a new one with one tap (#556 §4.3). Nothing is
// read or written anywhere else: no database, no Supabase call, no log. The
// cookie holds only which mail it was and the address. A POST with the address
// writes it; a POST with no body (the beacon sent after a sign-in) removes it.

/** Longest address accepted by the mail standard. */
const MAX_EMAIL_LENGTH = 254;

function empty(status: number) {
  const response = new NextResponse(null, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) return empty(403);
  const body = await request.text();
  if (!body) {
    const response = empty(204);
    clearLinkAddressCookie(response, request.nextUrl.origin);
    return response;
  }
  let kind: unknown;
  let email: unknown;
  try {
    ({ kind, email } = JSON.parse(body));
  } catch {
    return empty(400);
  }
  if (
    (kind !== "password" && kind !== "conferma") ||
    typeof email !== "string" ||
    email.length > MAX_EMAIL_LENGTH ||
    !email.includes("@")
  ) {
    return empty(400);
  }
  const response = empty(204);
  response.cookies.set(
    LINK_ADDRESS_COOKIE_NAME,
    encodeLinkAddress(kind, email),
    cookieOptionsFor(
      linkAddressCookieOptions(request.nextUrl.origin),
      isSharedDevice(request.cookies),
    ),
  );
  return response;
}
