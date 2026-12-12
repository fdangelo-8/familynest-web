"use client";

import { Button } from "@/components/ui/Button/Button";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import {
  formatDayNumber,
  formatTime,
  toDayKey,
  type Instant,
} from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { maskedTitle } from "./detail-model";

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

/** The two texts of the sheet and of the page. */
export function MaskedEventContent({
  startsAt,
  endsAt,
  authorName,
}: MaskedEventInfo) {
  return (
    <div className="impegno-occupato">
      <p className="impegno-occupato__testo">
        {t(m.maskedText, {
          day: formatDayNumber(startsAt),
          from: formatTime(startsAt),
          to: formatTime(endsAt),
          name: authorName,
        })}
      </p>
      <p className="impegno-occupato__nota">{m.maskedSmall}</p>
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
export function MaskedEventPage(info: MaskedEventInfo) {
  return (
    <div className="impegno" data-testid="impegno-occupato-pagina">
      <h1 className="impegno__titolo" tabIndex={-1}>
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
