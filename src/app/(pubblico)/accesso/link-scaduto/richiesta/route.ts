import { NextResponse, type NextRequest } from "next/server";
import { isRateLimit } from "@/components/accesso/fields";
import {
  LINK_ADDRESS_COOKIE_NAME,
  clearLinkAddressCookie,
  decodeLinkAddress,
  type LinkAddressKind,
} from "@/lib/auth/link-address-cookie";
import { isSameOriginPost } from "@/lib/auth/same-origin-post";
import { readInviteToken } from "@/lib/invitations";
import { buildAuthCallbackLink } from "@/lib/origin";
import { createClient } from "@/lib/supabase/server";

// The button of «link scaduto» (#556 §4.2, §4.3). The body says only which
// page it is: the address and the invitation token come from HttpOnly cookies.
// The answer never carries them, and never says whether an account exists.
//  200 asked · 409 nothing remembered to ask with · 500 technical error.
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
    const sent = await sendLink(tipo, remembered.email, request.nextUrl.origin);
    if (!sent) return empty(500);
    const response = empty(200);
    // The new link has left: the address is no longer needed.
    clearLinkAddressCookie(response, request.nextUrl.origin);
    return response;
  } catch {
    return empty(500);
  }
}
