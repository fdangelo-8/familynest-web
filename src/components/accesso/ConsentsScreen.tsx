"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { finishConsents } from "@/app/(pubblico)/accesso/consensi/actions";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { ConsentGroup } from "@/components/ui/ConsentGroup/ConsentGroup";
import { TextField } from "@/components/ui/Field/Field";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { clearDeviceData } from "@/lib/device-data";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import {
  consentItems,
  legalVersions,
  NO_CONSENTS,
  type ConsentChoices,
  type LegalVersions,
} from "./consents";
import { focusById } from "./fields";
import { NetworkNotice } from "./Notices";
import { HOME_PHRASE } from "./phrases";

const t = it.accessoA20;
const NAME_ID = "accesso-consensi-nome";
const BLOCKED_ID = "accesso-consensi-motivo";
const NAME_MAX = 100;

type Outcome = "ok" | "changed" | "network";

/** Writes the choices of the current account with the RPCs of DB-4. */
async function save(
  name: string | null,
  choices: ConsentChoices,
  versions: LegalVersions,
): Promise<Outcome> {
  try {
    const supabase = createClient();
    if (name !== null) {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) return "network";
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: name })
        .eq("id", data.user.id);
      if (error) return "network";
    }
    const { error } = await supabase.rpc("accept_required_consents", {
      // A document with no published version yet is sent as null.
      p_terms_version_id: versions.terms as string,
      p_privacy_version_id: versions.privacy as string,
      p_adult: true,
    });
    if (error) return error.code === "22023" ? "changed" : "network";
    // After a confirmation every choice is written, the «no» too.
    if (name !== null || choices.news) {
      const { error: newsError } = await supabase.rpc("set_consent", {
        p_kind: "product_news_email",
        p_granted: choices.news,
        p_source: name !== null ? "first_use" : "signup",
      });
      if (newsError) return "network";
    }
    return "ok";
  } catch {
    return "network";
  }
}

/** «Esci», the one way out, with the note about the deletion after 7 days. */
function ExitForm({ disabled }: { disabled: boolean }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);
  return (
    <form
      method="post"
      action="/auth/signout"
      className="accesso-esci"
      onSubmit={() => {
        clearDeviceData();
        setLeaving(true);
      }}
    >
      <Button
        type="submit"
        variant="link"
        loading={leaving}
        disabled={disabled && !leaving}
      >
        {leaving ? t.signingOut : t.signOut}
      </Button>
    </form>
  );
}

/**
 * `/accesso/consensi` (A20 #553 §8): for who signs in with Apple or Google, for
 * accounts made before the consents, and after the confirmation of the address
 * (then with the name, CA-S14b). Only the choices of the current account.
 */
export function ConsentsScreen({
  initialName,
  fromProvider,
  versions: initialVersions,
  next,
}: {
  /** Set only after a confirmation: the name to see again */
  initialName: string | null;
  /** Apple or Google: the note about the deletion (CA-51) */
  fromProvider: boolean;
  versions: LegalVersions;
  /** Where the person was going; checked again on the server */
  next: string | null;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [choices, setChoices] = useState(NO_CONSENTS);
  const [versions, setVersions] = useState(initialVersions);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<"changed" | "network" | null>(null);
  const busy = useRef(false);
  const changedRef = useRef<HTMLDivElement>(null);
  const withName = initialName !== null;
  const blocked = !choices.terms || !choices.adult;

  useEffect(() => {
    if (notice === "changed") changedRef.current?.focus();
  }, [notice]);

  async function send() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setNotice(null);
    const outcome = await save(
      withName ? name.trim() : null,
      choices,
      versions,
    );
    if (outcome === "ok") {
      try {
        const { destination } = await finishConsents(next);
        router.replace(destination);
        return;
      } catch {
        setNotice("network");
      }
    } else if (outcome === "changed") {
      const { data } = await createClient().rpc("get_legal_versions");
      if (data) setVersions(legalVersions(data));
      setChoices(NO_CONSENTS);
      setNotice("changed");
    } else {
      setNotice("network");
    }
    busy.current = false;
    setPending(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || blocked) return;
    if (withName) {
      const trimmed = name.trim();
      setName(trimmed);
      const problem =
        !trimmed || trimmed.length > NAME_MAX ? t.nameEmpty : null;
      setNameError(problem);
      if (problem) {
        focusById(NAME_ID);
        return;
      }
    }
    void send();
  }

  return (
    <main>
      <AccessFrame phrase={HOME_PHRASE}>
        <div className="accesso-modulo">
          <h1 className="accesso-titolo t-titolo-pagina">{t.consentsTitle}</h1>
          <p className="accesso-testo">{t.consentsLead}</p>
          {notice === "changed" ? (
            <div className="accesso-blocco">
              <Alert variant="info" alertRef={changedRef} tabIndex={-1}>
                {t.versionChanged}
              </Alert>
            </div>
          ) : notice === "network" ? (
            <div className="accesso-blocco">
              <NetworkNotice
                text={t.consentsFailed}
                onRetry={() => void send()}
              />
            </div>
          ) : null}
          <form
            id="accesso-consensi-modulo"
            method="post"
            action="/accesso/mail/invio"
            className="accesso-modulo__campi"
            noValidate
            onSubmit={handleSubmit}
          >
            {withName ? (
              <TextField
                id={NAME_ID}
                className="accesso-blocco"
                label={t.name}
                autoComplete="given-name"
                maxLength={NAME_MAX}
                value={name}
                readOnly={pending}
                onChange={(event) => setName(event.target.value)}
                error={nameError ?? undefined}
              />
            ) : null}
            <ConsentGroup
              className="accesso-consensi accesso-consensi--largo"
              legend={it.accesso.consentsLegend}
              items={consentItems(choices, setChoices, pending)}
            />
          </form>
          <div className="accesso-pagina__piede accesso-pagina__piede--filo">
            <Button
              type="submit"
              form="accesso-consensi-modulo"
              full
              loading={pending}
              disabled={blocked}
              aria-describedby={blocked ? BLOCKED_ID : undefined}
            >
              {pending ? t.saving : t.continue}
            </Button>
            {blocked ? (
              <VisuallyHidden>
                <span id={BLOCKED_ID}>{t.signUpBlocked}</span>
              </VisuallyHidden>
            ) : null}
            <ExitForm disabled={pending} />
            {fromProvider ? (
              <p className="accesso-nota">{t.cleanupNote}</p>
            ) : null}
          </div>
        </div>
      </AccessFrame>
    </main>
  );
}
