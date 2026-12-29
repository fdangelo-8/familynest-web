"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { AccountSentence, SignOutLink } from "./AccountLine";
import { ClearRecentSearches } from "./ClearRecentSearches";
import { NetworkNotice } from "./Notices";
import { HOME_PHRASE } from "./phrases";
import { it } from "@/lib/i18n/messages/it";

const t = it.accessoA20;

/**
 * `/accesso/mail-confermata`: the address is confirmed and the person is in.
 * Says with which account, so on a shared device nobody goes on with the
 * wrong one. «Continua» goes where the sign-in would have gone.
 */
export function ConfirmedScreen({
  email,
  destination,
}: {
  email: string;
  destination: string;
}) {
  const [leaving, setLeaving] = useState(false);
  return (
    <main tabIndex={-1}>
      <ClearRecentSearches />
      <AccessFrame phrase={HOME_PHRASE}>
        <Icon
          name="circle-check"
          size="xl"
          className="accesso-icona accesso-icona--ok"
        />
        <h1 className="accesso-titolo accesso-titolo--icona t-titolo-pagina">
          {t.confirmedTitle}
        </h1>
        <p className="accesso-testo accesso-testo--vista">
          <AccountSentence email={email} />
        </p>
        <Button
          variant="primary"
          href={destination}
          full
          inactive={leaving}
          data-testid="mail-confermata-continua"
          className="accesso-invio"
        >
          {t.continue}
        </Button>
        <div className="accesso-non-tu">
          <SignOutLink onPendingChange={setLeaving} />
        </div>
      </AccessFrame>
    </main>
  );
}

/** The session could not be read: never the content, only «Riprova». */
export function ConfirmedError() {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);

  const retry = () => {
    if (retrying) return;
    setRetrying(true);
    startTransition(() => {
      router.refresh();
      setRetrying(false);
    });
  };

  return (
    <main tabIndex={-1}>
      <AccessFrame phrase={HOME_PHRASE}>
        <h1 className="accesso-titolo t-titolo-pagina">{t.confirmedTitle}</h1>
        <div className="accesso-blocco">
          <NetworkNotice
            text={t.confirmedFailed}
            onRetry={retry}
            focus={false}
          />
        </div>
      </AccessFrame>
    </main>
  );
}
