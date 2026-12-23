import Link from "next/link";
import type { Ref } from "react";
import { Icon } from "@/components/ui/Icon/Icon";
import { formatLongDay, formatTime } from "@/lib/datetime";
import { it } from "@/lib/i18n/messages/it";
import { t } from "@/lib/i18n/translate";
import type { SummaryRow } from "./model";

const HEADING = "riepilogo-titolo";

/** «Da stamattina, in casa» (`.riepilogo-casa`): only when it has rows. */
export function Summary({
  rows,
  now,
  titleRef,
}: {
  rows: readonly SummaryRow[];
  now: Date;
  titleRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <section className="riepilogo-casa" aria-labelledby={HEADING}>
      <h2
        className="riepilogo-casa__titolo"
        id={HEADING}
        tabIndex={-1}
        ref={titleRef}
      >
        {it.notifiche.summaryTitle}
      </h2>
      <p className="riepilogo-casa__sotto">
        {t(it.notifiche.summaryUpdated, {
          day: formatLongDay(now),
          time: formatTime(now),
        })}
      </p>
      <ul className="riepilogo-casa__righe">
        {rows.map((row) => {
          const content = (
            <>
              <Icon
                name={row.icon}
                size="l"
                className="riepilogo-casa__icona"
              />
              <span className="riepilogo-casa__testo">{row.text}</span>
              {row.href ? (
                <Icon
                  name="chevron-right"
                  size="m"
                  className="riepilogo-casa__freccia"
                />
              ) : null}
            </>
          );
          return (
            <li key={row.key}>
              {row.href ? (
                <Link href={row.href} className="riepilogo-casa__riga">
                  {content}
                </Link>
              ) : (
                <div className="riepilogo-casa__riga">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
