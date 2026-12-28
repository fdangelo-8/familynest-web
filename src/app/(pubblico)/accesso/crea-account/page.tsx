import type { Metadata } from "next";
import { legalVersions } from "@/components/accesso/consents";
import { SignUpScreen } from "@/components/accesso/SignUpScreen";
import { redirectIfSignedIn } from "@/lib/auth/destination";
import { pageTitle } from "@/lib/brand";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: pageTitle(it.accessoA20.titleSignUp),
};

export default async function CreaAccountPage() {
  await redirectIfSignedIn();
  // If the versions cannot be read the page sends null and the database does
  // not write the consents: they are asked again at the first sign-in.
  let rows = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("get_legal_versions");
    rows = data;
  } catch {
    rows = null;
  }
  return <SignUpScreen versions={legalVersions(rows)} />;
}
