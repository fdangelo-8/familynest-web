import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { NewPasswordScreen } from "@/components/accesso/NewPasswordScreen";
import {
  AFTER_CONFIRM_COOKIE_NAME,
  afterConfirmStep,
} from "@/lib/auth/after-confirm";
import { consentsPath } from "@/lib/auth/consents-path";
import { requireRecoverySession } from "@/lib/auth/recovery";
import { RECOVERY_EXPIRED_PATH } from "@/lib/auth/recovery-cookie";
import { safeNextPath } from "@/lib/auth/safe-next";
import { pageTitle } from "@/lib/brand";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: pageTitle(it.accessoA20.titleNewPassword),
};

export default async function NuovaPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { next } = await searchParams;
  // Checked on the server, here and where it is used.
  const safeNext = safeNextPath((Array.isArray(next) ? next[0] : next) ?? null);
  // Either the step after the confirmation of the address (CA-S14b), or a
  // recovery: session AND recovery cookie, otherwise «link scaduto».
  const step = afterConfirmStep(
    (await cookies()).get(AFTER_CONFIRM_COOKIE_NAME)?.value,
  );
  if (step === "consents") redirect(consentsPath(safeNext));
  const choose = step === "password";
  if (!choose) await requireRecoverySession();

  // The address is used by the password manager.
  let email: string | undefined;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (!error) email = data.user?.email;
  } catch {
    email = undefined;
  }
  // redirect() throws: it stays outside the try block.
  if (!email) redirect(RECOVERY_EXPIRED_PATH);
  return (
    <NewPasswordScreen
      email={email}
      choose={choose}
      next={choose ? safeNext : null}
    />
  );
}
