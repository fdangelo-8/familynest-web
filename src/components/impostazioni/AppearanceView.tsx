"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { setAppearance } from "@/app/(app)/impostazioni/actions";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { List, ListRow } from "@/components/ui/List/List";
import {
  applyAppearance,
  parseAppearance,
  type Appearance,
} from "@/lib/appearance";
import { t } from "@/lib/i18n";
import {
  getLongToasts,
  getServerLongToasts,
  setLongToasts,
  subscribeLongToasts,
} from "@/lib/toast-length";
import { useDevice, useReducedMotion, useSaver } from "./hooks";
import { it } from "./messages/it";
import type { Failure } from "./model";
import { OfflineNotice, SaveAlert, SwitchRow } from "./Parts";

/**
 * `/impostazioni/aspetto`: light, dark or like the device, the movement (§4)
 * and how long the messages at the bottom stay (#1209).
 */
export function AppearanceView({
  appearance: initial,
  otherName,
}: {
  appearance: Appearance;
  /** First other adult with an account, for the note «può tenere il suo» */
  otherName: string | null;
}) {
  const router = useRouter();
  const device = useDevice();
  const reduced = useReducedMotion();
  const longToasts = useSyncExternalStore(
    subscribeLongToasts,
    getLongToasts,
    getServerLongToasts,
  );
  const [appearance, setLook] = useState(initial);
  const [failure, setFailure] = useState<Failure | null>(null);
  const saver = useSaver();
  const computer = device === "computer";

  async function choose(value: string) {
    if (saver.has("look")) return;
    const next = parseAppearance(value);
    const previous = appearance;
    setFailure(null);
    setLook(next);
    applyAppearance(next);
    const result = await saver.run("look", () => setAppearance(next));
    if (result && !result.ok) {
      setLook(previous);
      applyAppearance(previous);
      setFailure(result.reason);
    } else if (result) {
      // The list of the computer lives in the layout: it reads the look again.
      router.refresh();
    }
  }

  const motionText = computer
    ? reduced
      ? it.motionComputerOn
      : it.motionComputerOff
    : reduced
      ? it.motionPhoneOn
      : it.motionPhoneOff;

  return (
    <>
      <OfflineNotice />
      <h1 className="impostazioni__titolo">{it.appearance}</h1>

      <div className="impostazioni__gruppo">
        <ChoiceGroup
          label={it.appearanceGroup}
          value={appearance}
          onChange={(value) => void choose(value)}
          busy={saver.busy.has("look")}
          options={[
            { value: "chiaro", title: it.light, icon: "sun" },
            { value: "scuro", title: it.dark, icon: "moon" },
            {
              value: "sistema",
              title: computer ? it.likeComputer : it.likePhone,
              line: computer ? it.likeComputerLine : it.likePhoneLine,
              icon: computer ? "monitor" : "smartphone",
            },
          ]}
        />
      </div>
      {failure ? (
        <SaveAlert
          reason={failure}
          network={it.appearanceFailedNetwork}
          server={it.appearanceFailedServer}
        />
      ) : null}

      <h2 className="impostazioni__sezione">{it.movement}</h2>
      <List flush>
        <ListRow icon="zap" title={it.reduceMotion} text={motionText} />
      </List>
      <p className="impostazioni__nota">{it.motionNote}</p>

      <h2 className="impostazioni__sezione">{it.toastSection}</h2>
      <List flush>
        <SwitchRow
          icon="hourglass"
          title={it.longToasts}
          line={computer ? it.longToastsComputer : it.longToastsPhone}
          checked={longToasts}
          busy={false}
          onChange={setLongToasts}
        />
      </List>
      {otherName ? (
        <p className="impostazioni__nota">
          {t(it.appearanceOwn, { name: otherName })}
        </p>
      ) : null}
    </>
  );
}
