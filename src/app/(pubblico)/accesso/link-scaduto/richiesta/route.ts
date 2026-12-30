import { NextResponse, type NextRequest } from "next/server";
import { isRateLimit } from "@/components/accesso/fields";
import {
  LINK_ADDRESS_COOKIE_NAME,
  clearLinkAddressCookie,
  decodeLinkAddress,
  type LinkAddressKind,
} from "@/lib/auth/link-address-cookie";
import { consumeLinkRequestSlot } from "@/lib/auth/link-request-limit";
import { isSameOriginPost } from "@/lib/auth/same-origin-post";
import { readInviteToken } from "@/lib/invitations";
import { buildAuthCallbackLink } from "@/lib/origin";
import { createClient } from "@/lib/supabase/server";

// The button of «link scaduto» (#556 §4.2, §4.3). The body says only which
// page it is: the address and the invitation token come from HttpOnly cookies.
// The answer never carries them, and never says whether an account exists.
//  200 asked · 409 nothing remembered to ask with · 500 technical error.
// The requests that lead to a mail are limited per IP (#1087).
// Never log the address or the token.

function empty(status: number) {
  const response = new NextResponse(null, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/** Sends a new mail link. `false` only for a technical error (network, 5xx). */
async function sendLink(
  kind: LinkAddressKind,
  email: string,
  origin: string,
): Promise<boolean> {
  const supabase = await createClient();
  const redirect = buildAuthCallbackLink(origin, kind);
  const { error } =
    kind === "password"
      ? await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: redirect,
        })
      : await supabase.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: redirect },
        });
  // Too many requests, or an address with nothing to send: same answer.
  if (!error || isRateLimit(error)) return true;
  return !!error.status && error.status < 500;
}

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) return empty(403);
  let tipo: unknown;
  try {
    ({ tipo } = await request.json());
  } catch {
    return empty(400);
  }

  try {
    if (tipo === "invito") {
      const token = readInviteToken(request.cookies);
      if (!token) return empty(409);
      const supabase = await createClient();
      // The database decides whom to tell and how often, and answers nothing.
      const { error } = await supabase.rpc("request_invitation_link", {
        p_token: token,
      });
      return empty(error ? 500 : 200);
    }

    if (tipo !== "password" && tipo !== "conferma") return empty(400);
    const remembered = decodeLinkAddress(
      request.cookies.get(LINK_ADDRESS_COOKIE_NAME)?.value,
    );
    if (remembered?.kind !== tipo) return empty(409);
    // Only a request that would lead to a mail is counted. Over the limit no
    // mail is asked for, and the answer is that of a link that left (#1087).
    const slot = await consumeLinkRequestSlot(request.headers);
    if (slot === "error") return empty(500);
    if (slot === "allowed") {
      const origin = request.nextUrl.origin;
      if (!(await sendLink(tipo, remembered.email, origin))) return empty(500);
    }
    const response = empty(200);
    // The address is no longer needed.
    clearLinkAddressCookie(response, request.nextUrl.origin);
    return response;
  } catch {
    return empty(500);
  }
}
