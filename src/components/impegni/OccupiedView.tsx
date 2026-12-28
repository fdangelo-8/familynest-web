"use client";

import type { Ref } from "react";
import { Button } from "@/components/ui/Button/Button";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import {
  formatDayNumber,
  formatTime,
  startOfDay,
  toDayKey,
  toTimeFieldValue,
  type Instant,
} from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { lastDayKey, maskedTitle } from "./detail-model";

const m = it.impegno;

/**
 * What a private event says to who cannot see it (`cb1-05`, #536): only the
 * hours and the name of the author. The rows «occupato» of the calendars
 * (A1, A4, A5, A6) open `MaskedEventSheet` with the start, the end and the
 * author they already have; nothing else of the event exists in the browser.
 */
export type MaskedEventInfo = {
  startsAt: Instant;
  endsAt: Instant;
  /** Name of the author: it is part of the masked title */
  authorName: string;
};

/**
 * The database does not say «all day» of a private event (#824): it is when
 * both ends are midnight in Rome.
 */
function texts({ startsAt, endsAt, authorName: name }: MaskedEventInfo) {
  const startKey = toDayKey(startsAt);
  const allDay =
    toTimeFieldValue(startsAt) === "00:00" &&
    toTimeFieldValue(endsAt) === "00:00" &&
    toDayKey(endsAt) > startKey;
  if (!allDay) {
    return {
      text: t(m.maskedText, {
        day: formatDayNumber(startsAt),
        from: formatTime(startsAt),
        to: formatTime(endsAt),
        name,
      }),
      small: m.maskedSmall,
    };
  }
  const lastKey = lastDayKey(startsAt, endsAt);
  if (lastKey <= startKey) {
    return {
      text: t(m.maskedTextAllDay, { day: formatDayNumber(startsAt), name }),
      small: m.maskedSmallAllDay,
    };
  }
  // The month only when the two days are in different months.
  const options = {
    capitalized: false,
    withMonth: startKey.slice(0, 7) !== lastKey.slice(0, 7),
  };
  return {
    text: t(m.maskedTextAllDayMany, {
      from: formatDayNumber(startsAt, options),
      to: formatDayNumber(startOfDay(lastKey), options),
      name,
    }),
    small: m.maskedSmallAllDayMany,
  };
}

/** The two texts of the sheet, of the page and of the panel. */
export function MaskedEventContent(info: MaskedEventInfo) {
  const { text, small } = texts(info);
  return (
    <div className="impegno-occupato">
      <p className="impegno-occupato__testo">{text}</p>
      <p className="impegno-occupato__nota">{small}</p>
    </div>
  );
}

/** The sheet opened by the row «occupato» of a calendar. «Ho capito» closes it. */
export function MaskedEventSheet({
  open,
  onClose,
  ...info
}: MaskedEventInfo & { open: boolean; onClose: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={maskedTitle(info.authorName)}
      footer={
        <div className="foglio__piede-riga">
          <Button full onClick={onClose} data-testid="occupato-ho-capito">
            {it.news.sheetGotIt}
          </Button>
        </div>
      }
      data-testid="impegno-occupato"
    >
      <MaskedEventContent {...info} />
    </Sheet>
  );
}

/**
 * The same content on the page of the address (`h1` = masked title). «Ho
 * capito» goes to the calendar, view Day, of that day.
 */
export function MaskedEventPage({
  headRef,
  ...info
}: MaskedEventInfo & {
  /** The `h1`, where the focus goes once the page is read */
  headRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="impegno" data-testid="impegno-occupato-pagina">
      <h1 ref={headRef} className="impegno__titolo" tabIndex={-1}>
        {maskedTitle(info.authorName)}
      </h1>
      <MaskedEventContent {...info} />
      <div className="impegno__occupato-azione">
        <Button
          full
          href={`/calendario/giorno?giorno=${toDayKey(info.startsAt)}`}
        >
          {it.news.sheetGotIt}
        </Button>
      </div>
    </div>
  );
}
