import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Gives a throwaway user the two required consents (terms and privacy, adult),
 * with the versions in force, as accept_required_consents() would. Needs the
 * administrative client. Without them the user would stop at /accesso/consensi
 * once the app checks the consents on entry. Never for the tests of that page:
 * those use the user D (no consents) or an account created without this call.
 */
export async function grantRequiredConsents(
  admin: SupabaseClient,
  userId: string,
): Promise<void> {
  const { data: versions, error: versionsError } =
    await admin.rpc("get_legal_versions");
  if (versionsError) {
    throw new Error(`Versioni legali non lette: ${versionsError.message}`);
  }
  const versionOf = (document: "terms" | "privacy") =>
    (versions as { document: string; version_id: string }[] | null)?.find(
      (v) => v.document === document,
    )?.version_id ?? null;
  const { error } = await admin.from("consent_records").insert(
    (["terms_and_privacy", "adult"] as const).map((kind) => ({
      user_id: userId,
      kind,
      granted: true,
      terms_version_id: versionOf("terms"),
      privacy_version_id: versionOf("privacy"),
      source: "signup",
    })),
  );
  if (error) throw new Error(`Consensi di prova non scritti: ${error.message}`);
}
