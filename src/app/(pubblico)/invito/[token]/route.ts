import { NextResponse, type NextRequest } from "next/server";
import { getInvitationPreview } from "@/lib/invitation-preview";
import {
  INVITE_COOKIE_NAME,
  INVITE_ENDED_PATH,
  INVITE_WELCOME_PATH,
  clearInviteCookieOptions,
  expiredInviteCookieOptions,
  inviteCookieOptions,
  isValidInviteToken,
} from "@/lib/invitations";
import { createClient } from "@/lib/supabase/server";

// The invitation link: `/invito/<token>`. A technical route, no interface.
// The token is a credential: it goes into an HttpOnly cookie and leaves the
// address with a 303. Never log it, never put it in `next`.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { origin } = request.nextUrl;
  const { token } = await params;

  const goTo = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin), 303);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  };

  // The invitation cannot be used: no cookie, then «Link scaduto».
  const ended = () => {
    const response = goTo(INVITE_ENDED_PATH);
    response.cookies.set(
      INVITE_COOKIE_NAME,
      "",
      clearInviteCookieOptions(origin),
    );
    return response;
  };

  // A token that is not 64 lowercase hex characters never reaches the database.
  if (!isValidInviteToken(token)) return ended();

  // The cookie lasts 24 hours, or less if the invitation expires sooner.
  let expiresAt: string | null = null;
  try {
    const preview = await getInvitationPreview(
      await createClient(),
      token,
      false,
    );
    if (preview.status === "invalid") return ended();
    if (preview.status === "expired") {
      // Kept 24 hours from now: «Link scaduto» names who invited and offers
      // «Chiedi un link nuovo».
      const response = goTo(INVITE_ENDED_PATH);
      response.cookies.set(
        INVITE_COOKIE_NAME,
        token,
        expiredInviteCookieOptions(origin),
      );
      return response;
    }
    if (preview.status === "valid") expiresAt = preview.expiresAt;
    // On a technical error the cookie is kept: /invito shows the error page
    // with «Riprova» and the link still works afterwards.
  } catch {
    // Same as a technical error.
  }

  const options = inviteCookieOptions(origin, expiresAt);
  if (!options) return ended();
  const response = goTo(INVITE_WELCOME_PATH);
  response.cookies.set(INVITE_COOKIE_NAME, token, options);
  return response;
}
