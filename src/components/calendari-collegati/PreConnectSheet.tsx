"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button/Button";
import type { IconName } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { brandText, messages } from "@/lib/brand";
import type { OAuthProviderId } from "@/lib/calendar-sync/types";
import { ConnectForm } from "./ConnectForm";
import { PROVIDER_COMPANY, PROVIDER_SERVICE } from "./model";

const texts = messages.calendariCollegati;

/**
 * «Prima di collegare» (cb1-40): what is read, what is not, and the button
 * that leads to the page of the provider in the same window. The X, Esc and
 * the veil close it without doing anything; while leaving it cannot close.
 */
export function PreConnectSheet({
  provider,
  online,
  onClose,
}: {
  provider: OAuthProviderId;
  online: boolean;
  onClose: () => void;
}) {
  const service = PROVIDER_SERVICE[provider];
  const company = PROVIDER_COMPANY[provider];
  const rows: ReadonlyArray<[IconName, string, string]> = [
    ["eye", texts.beforeReadTitle, texts.beforeReadText],
    [
      "eye-off",
      texts.beforeNotReadTitle,
      brandText(texts.beforeNotReadText, { service }),
    ],
    ["lock", texts.beforeBusyTitle, texts.beforeBusyText],
    ["link", texts.beforeUnlinkTitle, texts.beforeUnlinkText],
  ];
  const [leaving, setLeaving] = useState(false);
  const formId = `collega-${provider}`;
  const title = brandText(texts.beforeTitle, { service });

  return (
    <Sheet
      open
      tall
      titleSize="pagina"
      layout="finestra-media"
      locked={leaving}
      title={title}
      onClose={onClose}
      footer={
        <div className="collegati__piede">
          <Button
            type="submit"
            form={formId}
            full
            icon="external-link"
            loading={leaving}
            inactive={!online}
          >
            {brandText(texts.continueTo, { company })}
          </Button>
          <p className="collegati__password">
            {brandText(texts.passwordNote, { company })}
          </p>
        </div>
      }
    >
      <p className="collegati__frase">
        {brandText(texts.beforeText, { company })}
      </p>
      <p className="titoletto-gruppo collegati__titoletto">
        {texts.beforeLabel}
      </p>
      <List flush lines={false}>
        {rows.map(([icon, rowTitle, text]) => (
          <ListRow key={icon} icon={icon} title={rowTitle} text={text} />
        ))}
      </List>
      <ConnectForm
        provider={provider}
        id={formId}
        className="collegati__modulo"
        onSubmitting={setLeaving}
      >
        {() => null}
      </ConnectForm>
    </Sheet>
  );
}
