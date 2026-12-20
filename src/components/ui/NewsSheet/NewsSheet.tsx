"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import type { NewsRelease } from "@/lib/news";
import { useNews } from "../AppFrame/NewsState";
import { Button } from "../Button/Button";
import { Icon } from "../Icon/Icon";
import { Sheet, SheetFooterGroups } from "../Sheet/Sheet";

/** Where «Tutte le novità» leads. */
const NEWS_PATH = "/impostazioni/novita";

/** The thanks of the highlights with a name, in the order of the rows. */
function thanksOf(release: NewsRelease): string[] {
  const lines: string[] = [];
  for (const item of release.highlights) {
    if (item.credit.kind === "name" && item.creditTopic !== null) {
      lines.push(
        t(it.news.thanks, { name: item.credit.name, topic: item.creditTopic }),
      );
    }
  }
  return lines;
}

/**
 * «Che cosa c'è di nuovo» (B5 #564, §5 of the graphic specification): the
 * sheet of the latest major release, shown once, only on arriving at Today.
 * Mounted in the frame; the provider of the news decides when (after 480 ms,
 * with the conditions of §4). It never has a loading, error or empty state:
 * if something cannot be read it does not come up.
 */
export function NewsSheet() {
  const { sheet } = useNews();
  // The sheet closed by the person: it stays closed while Today is the page.
  const [dismissed, setDismissed] = useState<string | null>(null);
  // «Ho capito» leaves with the usual exit; `onClose` runs after it.
  const [closeRequested, setCloseRequested] = useState(false);
  const showing = sheet !== null && sheet.id !== dismissed ? sheet : null;
  const showingId = showing?.id ?? null;
  const wasOpen = useRef(false);
  // «Tutte le novità»: the navigation brings the focus to the new page.
  const leaving = useRef(false);

  const close = useCallback(() => {
    if (showingId !== null) setDismissed(showingId);
    setCloseRequested(false);
  }, [showingId]);

  // The focus that was on the page itself (a full load) goes to the content
  // when the sheet is gone, so the next Tab starts from Today.
  const isOpen = showingId !== null;
  useEffect(() => {
    if (isOpen) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    if (leaving.current) {
      leaving.current = false;
      return;
    }
    if (document.activeElement === document.body) {
      document.getElementById("contenuto")?.focus();
    }
  }, [isOpen]);

  if (!showing) return null;

  return (
    <NewsSheetView
      release={showing}
      onClose={close}
      closeRequested={closeRequested}
      onGotIt={() => setCloseRequested(true)}
      onAll={() => {
        // It leaves without waiting for the exit.
        leaving.current = true;
        close();
      }}
    />
  );
}

/**
 * The sheet itself: the same one the frame shows and the gallery draws.
 * «Ho capito» (`onGotIt`) asks for the usual exit; «Tutte le novità» (`onAll`)
 * leaves at once and navigates.
 */
export function NewsSheetView({
  release,
  onClose,
  closeRequested,
  onGotIt,
  onAll,
}: {
  release: NewsRelease;
  onClose: () => void;
  closeRequested: boolean;
  onGotIt: () => void;
  onAll: () => void;
}) {
  const thanks = thanksOf(release);

  return (
    <Sheet
      open
      onClose={onClose}
      title={it.news.sheetTitle}
      layout="finestra-media"
      slowEntrance
      closeRequested={closeRequested}
      className="novita-foglio"
      data-testid="novita-foglio"
      footer={
        <SheetFooterGroups
          start={
            <Button variant="link" href={NEWS_PATH} onClick={onAll}>
              {it.news.sheetAll}
            </Button>
          }
        >
          <Button onClick={onGotIt} initialFocus>
            {it.news.sheetGotIt}
          </Button>
        </SheetFooterGroups>
      }
    >
      <ul className="novita-righe">
        {release.highlights.map((item, index) => (
          <li key={index}>
            <Icon name={item.icon} size="l" className="novita-righe__icona" />
            <div>
              <div className="novita-righe__titolo">{item.title}</div>
              <div className="novita-righe__riga">{item.line}</div>
            </div>
          </li>
        ))}
      </ul>
      {thanks.map((line, index) => (
        <p className="novita-righe__grazie" key={index}>
          {line}
        </p>
      ))}
    </Sheet>
  );
}
