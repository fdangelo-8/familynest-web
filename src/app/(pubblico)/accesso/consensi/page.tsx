import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { legalVersions } from "@/components/accesso/consents";
import { ConsentsScreen } from "@/components/accesso/ConsentsScreen";
import {
  AFTER_CONFIRM_COOKIE_NAME,
  afterConfirmStep,
} from "@/lib/auth/after-confirm";
import { requiredConsentsMissing } from "@/lib/auth/consents-path";
import { resolveDestination } from "@/lib/auth/destination";
import { RECOVERY_PATH } from "@/lib/auth/recovery-cookie";
import { safeNextPath } from "@/lib/auth/safe-next";
import { pageTitle } from "@/lib/brand";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: pageTitle(it.accessoA20.titleConsents),
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ConsensiPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { next: raw } = await searchParams;
  const next = safeNextPath(Array.isArray(raw) ? raw[0] : raw);
  await connection();

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/accesso");

  const step = afterConfirmStep(
    (await cookies()).get(AFTER_CONFIRM_COOKIE_NAME)?.value,
  );
  if (step === "password") {
    redirect(
      next
        ? `${RECOVERY_PATH}?next=${encodeURIComponent(next)}`
        : RECOVERY_PATH,
    );
  }

  const [consents, versions, profile] = await Promise.all([
    supabase.rpc("get_my_consents"),
    supabase.rpc("get_legal_versions"),
    // The name is read only for the step after a confirmation.
    step === "consents"
      ? supabase
          .from("profiles")
          .select("display_name")
          .eq("id", data.user.id)
          .maybeSingle()
      : null,
  ]);
  // Nothing missing and no step to finish: the person goes on.
  if (
    step === null &&
    !consents.error &&
    consents.data.length > 0 &&
    !requiredConsentsMissing(consents.data)
  ) {
    redirect(await resolveDestination(supabase, next));
  }

  // The provider comes from the identities, never from the metadata (CA-S15).
  const fromProvider = (data.user.identities ?? []).some(
    (identity) =>
      identity.provider === "google" || identity.provider === "apple",
  );

  return (
    <ConsentsScreen
      initialName={profile ? (profile.data?.display_name ?? "") : null}
      fromProvider={fromProvider}
      versions={legalVersions(versions.data)}
      next={next}
    />
  );
}
