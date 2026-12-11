"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  setDeliveryMode,
  setEveningTime,
} from "@/app/(app)/impostazioni/actions";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { List, ValueRow } from "@/components/ui/List/List";
import { isEveningDigestTime } from "@/lib/digest";
import { t } from "@/lib/i18n";
import { useSaver } from "./hooks";
import { it } from "./messages/it";
import type { DeliveryMode, Failure, SaveResult } from "./model";
import { OfflineNotice, SaveAlert } from "./Parts";
import { TimeSheet } from "./TimeSheet";

const MODES = ["each", "mine_now", "digest_only"] as const;

/** `/impostazioni/notifiche/ricezione`: how the notifications arrive. */
export function ReceptionView({
  mode: initialMode,
  eveningTime: initialTime,
}: {
  mode: DeliveryMode;
  eveningTime: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [time, setTime] = useState(initialTime);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [sheet, setSheet] = useState(false);
  const saver = useSaver();

  async function choose(value: string) {
    const next = MODES.find((candidate) => candidate === value);
    if (!next || saver.has("mode")) return;
    const previous = mode;
    setFailure(null);
    setMode(next);
    const result = await saver.run("mode", () => setDeliveryMode(next));
    if (result && !result.ok) {
      setMode(previous);
      setFailure(result.reason);
    } else if (result) {
      router.refresh();
    }
  }

  async function saveTime(next: string): Promise<SaveResult> {
    const result = await setEveningTime(next);
    if (result.ok) {
      setTime(next);
      router.refresh();
    }
    return result;
  }

  return (
    <>
      <OfflineNotice />
      <h1 className="impostazioni__titolo">{it.howToReceive}</h1>
      <p className="impostazioni__frase">{it.receptionIntro}</p>

      <div className="impostazioni__gruppo">
        <ChoiceGroup
          label={it.howToReceive}
          value={mode}
          onChange={(value) => void choose(value)}
          busy={saver.busy.has("mode")}
          options={[
            {
              value: "each",
              title: it.modeEach,
              line: it.modeEachLine,
              icon: "bell",
            },
            {
              value: "mine_now",
              title: it.modeMine,
              line: it.modeMineLine,
              icon: "inbox",
            },
            {
              value: "digest_only",
              title: it.modeDigest,
              line: it.modeDigestLine,
              icon: "moon",
            },
          ]}
        />
      </div>
      {failure ? (
        <SaveAlert
          reason={failure}
          network={it.modeFailedNetwork}
          server={it.modeFailedServer}
        />
      ) : null}

      <h2 className="impostazioni__sezione">{it.theDigest}</h2>
      <List flush>
        <ValueRow
          label={it.whenItArrives}
          value={t(it.everyEvening, { time })}
          action="change"
          onEdit={() => setSheet(true)}
        />
      </List>
      {sheet ? (
        <TimeSheet
          title={it.eveningSheetTitle}
          value={time}
          allowed={isEveningDigestTime}
          rangeError={it.eveningTimeRange}
          onSave={saveTime}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </>
  );
}
