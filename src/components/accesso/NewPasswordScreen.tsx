"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { finishRecovery } from "@/app/(pubblico)/accesso/nuova-password/actions";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Button } from "@/components/ui/Button/Button";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { PasswordField } from "@/components/ui/PasswordField/PasswordField";
import { rememberArrivalToast } from "@/lib/arrival-toast";
import { RECOVERY_EXPIRED_PATH } from "@/lib/auth/recovery-cookie";
import { clearDeviceData } from "@/lib/device-data";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import { focusById, isRateLimit, validateNewPassword } from "./fields";
import { LimitNotice, NetworkNotice } from "./Notices";
import { ALMOST_PHRASE } from "./phrases";

const t = it.accessoA20;
const PASSWORD_ID = "accesso-nuova-password";
const HINT_ID = "accesso-nuova-password-aiuto";

type Step = "change" | "others" | "finish";
type Failure = "same" | "weak" | "gone" | "limit" | "network";

/** The X of the phone: the one way out, which also closes the session. */
function CloseForm() {
  return (
    <form method="post" action="/auth/signout" onSubmit={clearDeviceData}>
      <IconButton icon="x" type="submit" aria-label={it.close} />
    </form>
  );
}

/**
 * `/accesso/nuova-password`. The password goes straight to Supabase (never
 * through our server), then the other sessions of the account are closed and
 * a server action deletes the recovery cookie and gives the destination.
 * With `choose` it is the step after the confirmation of the address
 * (CA-S14b): the password written at registration is accepted too.
 */
export function NewPasswordScreen({
  email,
  choose = false,
  next: afterNext = null,
}: {
  email: string;
  choose?: boolean;
  /** Where the person was going (only after a confirmation) */
  next?: string | null;
}) {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<"limit" | "network" | null>(null);

  const busy = useRef(false);
  // First step still to do: after a network failure «Riprova» goes on from
  // there, so a password already saved is not saved (and refused) twice.
  const next = useRef<Step>("change");

  useEffect(() => {
    document.getElementById(PASSWORD_ID)?.focus();
  }, []);

  async function runSteps(secret: string): Promise<Failure | null> {
    try {
      const supabase = createClient();
      if (next.current === "change") {
        const { error: updateError } = await supabase.auth.updateUser({
          password: secret,
        });
        if (updateError) {
          const same = updateError.code === "same_password";
          if (same && !choose) return "same";
          if (!same) {
            if (updateError.code === "weak_password") return "weak";
            if (
              updateError.status === 401 ||
              updateError.status === 403 ||
              updateError.code === "session_not_found"
            ) {
              return "gone";
            }
            return isRateLimit(updateError) ? "limit" : "network";
          }
        }
        next.current = "others";
      }
      if (next.current === "others") {
        // The other sessions of the account close, this one stays.
        const { error: signOutError } = await supabase.auth.signOut({
          scope: "others",
        });
        if (signOutError) return "network";
        next.current = "finish";
      }
      return null;
    } catch {
      return "network";
    }
  }

  async function save(secret: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setNotice(null);
    const failure = await runSteps(secret);

    if (failure === null) {
      try {
        const { destination } = await finishRecovery(afterNext);
        // The app and the onboarding have their own root layout: the page is
        // loaded again and a toast shown here would be lost, so the one that
        // arrives shows it (`ArrivalToast`).
        if (!choose && !destination.startsWith("/accesso")) {
          rememberArrivalToast("password-saved");
        }
        router.replace(destination);
        return;
      } catch {
        // The cookie could not be deleted: «Riprova» tries only this step.
        busy.current = false;
        setPending(false);
        setNotice("network");
        return;
      }
    }

    busy.current = false;
    setPending(false);
    switch (failure) {
      case "same":
        setError(t.passwordSame);
        focusById(PASSWORD_ID);
        break;
      case "weak":
        setError(t.passwordWeak);
        focusById(PASSWORD_ID);
        break;
      case "gone":
        router.replace(RECOVERY_EXPIRED_PATH);
        break;
      default:
        setNotice(failure);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setShown(false);
    const problem = validateNewPassword(
      password,
      choose ? t.passwordEmptyChoose : t.passwordEmptyNew,
    );
    setError(problem);
    if (problem) focusById(PASSWORD_ID);
    else void save(password);
  }

  return (
    <main tabIndex={-1}>
      <AccessFrame phrase={ALMOST_PHRASE} back={<CloseForm />}>
        <form
          method="post"
          action="/accesso/nuova-password/invio"
          className="accesso-modulo"
          noValidate
          onSubmit={handleSubmit}
        >
          <h1 className="accesso-titolo t-titolo-pagina">
            {choose ? t.chooseTitle : t.newTitle}
          </h1>
          <p className="accesso-testo">{choose ? t.chooseLead : t.newLead}</p>
          {notice === "network" ? (
            <div className="accesso-blocco">
              <NetworkNotice
                text={t.saveFailed}
                onRetry={() => void save(password)}
              />
            </div>
          ) : notice === "limit" ? (
            <div className="accesso-blocco">
              <LimitNotice text={t.tooMany} />
            </div>
          ) : null}
          {/* So the password manager knows which account it updates. */}
          <input
            type="email"
            autoComplete="username"
            value={email}
            readOnly
            hidden
          />
          <PasswordField
            id={PASSWORD_ID}
            className="accesso-campo"
            label={choose ? t.password : t.newPassword}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={error ?? undefined}
            aria-describedby={error ? undefined : HINT_ID}
            readOnly={pending}
            shown={shown}
            onShownChange={setShown}
          />
          {error ? null : (
            <p className="campo__aiuto accesso-aiuto" id={HINT_ID}>
              {t.passwordHint}
            </p>
          )}
          <Button
            type="submit"
            full
            loading={pending}
            className="accesso-invio accesso-invio--vicino"
          >
            {pending ? t.saving : t.savePassword}
          </Button>
        </form>
      </AccessFrame>
    </main>
  );
}
