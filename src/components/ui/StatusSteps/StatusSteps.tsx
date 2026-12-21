import { it } from "@/lib/i18n/messages/it";
import { t } from "@/lib/i18n";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";

export type StatusStep = {
  /** `reached`, `pending` (not reached yet) or `notNow` («non per ora») */
  state: "reached" | "pending" | "notNow";
  /** Label of the step («Ricevuta», «In lavorazione») */
  label: string;
  /** Day already written, as «2 settembre» (the page formats it with `src/lib`) */
  date?: string;
  /** Note of the team, shown between « » after the day */
  note?: string;
  /** Line under the label of the last step not reached («Ti avvisiamo quando arriva») */
  hint?: string;
};

export type StatusStepsProps = {
  steps: readonly StatusStep[];
  /** `id` of the title of the list (the h2 «A che punto è») */
  "aria-labelledby": string;
  className?: string;
  "data-testid"?: string;
};

const STEP_ICON: Record<StatusStep["state"], IconName> = {
  reached: "circle-check",
  pending: "clock",
  notNow: "x",
};

/**
 * Steps of «A che punto è» (`.tappe`, B6 #565 §3.2): an ordered list, one icon
 * and a label for each step, the day and the note under it. The page passes
 * the steps already worked out.
 */
export function StatusSteps({
  steps,
  "aria-labelledby": labelledBy,
  className,
  "data-testid": testId,
}: StatusStepsProps) {
  return (
    <ol
      className={cx("tappe", className)}
      aria-labelledby={labelledBy}
      data-testid={testId}
    >
      {steps.map((step, index) => {
        const under = step.date
          ? step.note
            ? t(it.proposals.stepDateNote, {
                date: step.date,
                note: step.note,
              })
            : step.date
          : step.hint;
        return (
          <li key={`${index}-${step.label}`} className="tappe__tappa">
            <Icon name={STEP_ICON[step.state]} size="l" />
            <div className="tappe__testo">
              <span className="tappe__etichetta">
                {step.label}
                {step.state === "pending" ? (
                  <VisuallyHidden>{it.proposals.stepNotYet}</VisuallyHidden>
                ) : null}
              </span>
              {under ? <span className="tappe__sotto">{under}</span> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
