import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ExpiredScreen } from "@/components/accesso/ExpiredScreen";
import { readInviteSession } from "@/components/invito/server";
import {
  LINK_ADDRESS_COOKIE_NAME,
  decodeLinkAddress,
} from "@/lib/auth/link-address-cookie";
import { redirectIfSignedIn } from "@/lib/auth/destination";
import { messages, pageTitle } from "@/lib/brand";
import { getInvitationPreview } from "@/lib/invitation-preview";
import { readInviteToken } from "@/lib/invitations";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Kind = "invito" | "password" | "conferma";

// `?tipo=invito` is an expired invitation, `?tipo=password` the recovery link;
// `conferma` and every other value (or none) is the confirmation link.
async function readKind(searchParams: SearchParams): Promise<Kind> {
  const { tipo } = await searchParams;
  const value = Array.isArray(tipo) ? tipo[0] : tipo;
  return value === "invito" || value === "password" ? value : "conferma";
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const kind = await readKind(searchParams);
  const texts = messages.systemPages.expired;
  const title = {
    invito: texts.invite.browserTitle,
    password: texts.password.browserTitle,
    conferma: texts.confirm.browserTitle,
  }[kind];
  return { title: pageTitle(title), robots: { index: false, follow: false } };
}

/**
 * The name of who invited, only for an expired invitation of the token in the
 * HttpOnly cookie (never in the address). Nothing else of the Nest is read.
 */
async function readInviterName(): Promise<string | null> {
  const token = readInviteToken(await cookies());
  if (!token) return null;
  const preview = await getInvitationPreview(
    await createClient(),
    token,
    false,
  );
  // Never say «not expired» for a failure: the error page has «Riprova».
  if (preview.status === "error") throw new Error("invitation preview");
  return preview.status === "expired" ? preview.inviterName : null;
}

export default async function LinkScadutoPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const kind = await readKind(searchParams);

  if (kind === "invito") {
    await connection();
    // Someone signed in without a Nest is the invited person: they stay. With
    // a Nest there is nothing to ask for, and the invitation cookie goes.
    const session = await readInviteSession(await createClient());
    if (session.kind === "user" && session.householdId) {
      redirect("/invito/chiudi?vai=oggi");
    }
    return (
      <ExpiredScreen
        kind={kind}
        inviterName={await readInviterName()}
        signedIn={session.kind === "user"}
      />
    );
  }

  // Someone who is already signed in never sees the sign-in pages.
  await redirectIfSignedIn();
  // The address stays on the server: the page learns only that there is one.
  const remembered = decodeLinkAddress(
    (await cookies()).get(LINK_ADDRESS_COOKIE_NAME)?.value,
  );
  return <ExpiredScreen kind={kind} remembered={remembered?.kind === kind} />;
}
