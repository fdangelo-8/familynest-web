import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AFTER_CONFIRM_COOKIE_NAME, afterConfirmStep } from "./after-confirm";
import { consentsPath } from "./consents-path";
import { RECOVERY_PATH } from "./recovery-cookie";

/**
 * Guard of the step after a confirmation, shared by the session checks of the
 * protected pages (`requireUser`, `loadNestFrame`): while the step is open the
 * person is sent back to it. This is the only place that decides whether a step
 * is open, so it is the only place to change when the mark moves to the server.
 *
 * No `next` is carried: a server page does not know its own address, and the
 * step ends on the usual destination of a sign-in.
 */
export async function enforceAfterConfirmStep(): Promise<void> {
  const store = await cookies();
  const step = afterConfirmStep(store.get(AFTER_CONFIRM_COOKIE_NAME)?.value);
  if (step === "password") redirect(RECOVERY_PATH);
  if (step === "consents") redirect(consentsPath(null));
}
