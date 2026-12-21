"use client";

import { useRef, useState } from "react";
import { dayAndMonth, type Instant } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import type {
  AnswerPreviewResult,
  PreviewAnswer,
} from "@/lib/preview-features";
import { Alert } from "../Alert/Alert";
import { Button } from "../Button/Button";
import { cx } from "../cx";
import { useToast } from "../Toast/ToastProvider";

export type PreviewNoticeProps = {
  /** Name of the feature in preview */
  name: string;
  /** Last day of the trial (`YYYY-MM-DD` or a date) */
  endsOn: Instant;
  /**
   * Answer of the reader so far; `null` when none. Read only at the first
   * render: later changes of the prop are ignored (the component owns it).
   */
  answer: PreviewAnswer | null;
  /**
   * Saves the answer (`answerPreview` of `src/lib/preview-features.ts`). It
   * resolves with the result and never throws.
   */
  save: (answer: PreviewAnswer) => Promise<AnswerPreviewResult>;
  /** Instant that decides if the year shows in the date; now by default */
  now?: Instant;
  className?: string;
  "data-testid"?: string;
};

/**
 * The notice of a feature in preview and the two answers (B6 #565 §3.5).
 * Owns the answer shown, the saving and the way back: the new answer shows at
 * once; if saving fails it goes back and a `Toast` says so (needs the
 * `ToastProvider`). A tap on the answer already chosen does nothing.
 */
export function PreviewNotice({
  name,
  endsOn,
  answer,
  save,
  now,
  className,
  "data-testid": testId,
}: PreviewNoticeProps) {
  const { showToast } = useToast();
  const [chosen, setChosen] = useState<PreviewAnswer | null>(answer);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  const choose = async (next: PreviewAnswer) => {
    if (inFlight.current || next === chosen) return;
    const before = chosen;
    inFlight.current = true;
    setChosen(next);
    setSaving(true);
    try {
      const result = await save(next);
      if (!result.ok) {
        setChosen(before);
        showToast({
          text:
            result.reason === "network"
              ? it.proposals.previewFailedNetwork
              : it.proposals.previewFailedServer,
        });
      }
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <div className={cx("prova", className)} data-testid={testId}>
      <Alert variant="info" icon="star" role="note" bordered>
        {t(it.proposals.previewNotice, {
          name,
          date: dayAndMonth(endsOn, now ?? new Date()),
        })}
      </Alert>
      <div
        className="prova__risposte"
        role="group"
        aria-label={it.proposals.previewGroup}
        aria-busy={saving || undefined}
      >
        <Button
          variant="quieto"
          small
          className={cx(
            "prova__risposta",
            chosen === "ok" && "prova__risposta--scelta",
          )}
          icon={chosen === "ok" ? "check" : undefined}
          pressed={chosen === "ok"}
          onClick={() => void choose("ok")}
        >
          {it.proposals.previewOk}
        </Button>
        <Button
          variant="link"
          className={cx(
            "prova__risposta",
            chosen === "problem" && "prova__risposta--scelta",
          )}
          icon={chosen === "problem" ? "check" : undefined}
          pressed={chosen === "problem"}
          onClick={() => void choose("problem")}
        >
          {it.proposals.previewProblem}
        </Button>
      </div>
    </div>
  );
}
