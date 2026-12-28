"use client";

import { useRef, useState } from "react";
import { ConnectList, ConnectRow } from "@/components/ui/ConnectRow/ConnectRow";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { messages } from "@/lib/brand";
import {
  PROVIDERS,
  PROVIDER_ICON,
  PROVIDER_LINE,
  PROVIDER_SERVICE,
  type ProviderKey,
} from "./model";

/**
 * «Collega un altro calendario»: one row for each provider, always all of them,
 * because a second account of the same provider can be linked. A row closes
 * this sheet and then `onClose` gets the provider: never two sheets together.
 */
export function ConnectSheet({
  online,
  onClose,
}: {
  online: boolean;
  onClose: (chosen: ProviderKey | null) => void;
}) {
  const chosen = useRef<ProviderKey | null>(null);
  const [leaving, setLeaving] = useState(false);
  return (
    <Sheet
      open
      layout="finestra-media"
      title={messages.calendariCollegati.connectAnother}
      closeRequested={leaving}
      onClose={() => onClose(chosen.current)}
    >
      <ConnectList>
        {PROVIDERS.map((provider, index) => (
          <ConnectRow
            key={provider}
            initialFocus={index === 0}
            service={PROVIDER_SERVICE[provider]}
            icon={PROVIDER_ICON[provider]}
            line={PROVIDER_LINE[provider]}
            status="idle"
            inactive={!online}
            onConnect={() => {
              chosen.current = provider;
              setLeaving(true);
            }}
          />
        ))}
      </ConnectList>
    </Sheet>
  );
}
