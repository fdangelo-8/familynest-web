"use client";

import { useMemo, useState, type MouseEvent } from "react";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import { Alert } from "@/components/ui/Alert/Alert";
import { usePageSearchParams } from "@/components/ui/AppFrame/usePageSearchParams";
import { Button } from "@/components/ui/Button/Button";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { Toggle } from "@/components/ui/Toggle/Toggle";
import { formatWeekParam, parseWeekParam, toDayKey } from "@/lib/datetime";
import { haptic } from "@/lib/haptic";
import { it as baseIt } from "@/lib/i18n/messages/it";
import { it } from "./messages/it";
import {
  DEFAULT_OPTIONS,
  buildMessage,
  optionsSummary,
  weekChoices,
  type MessageOptions,
} from "./model";
import { useMessageData } from "./useMessageData";

const WHATSAPP_ADDRESS = "https://wa.me/?text=";

type Notice = "copied" | "failed" | null;
type SheetName = "options" | "week" | null;

function MessageContent({ nowMs }: { nowMs: number }) {
  const searchParams = usePageSearchParams();
  const todayWeekKey = formatWeekParam(nowMs);
  const paramWeekKey = toDayKey(
    parseWeekParam(searchParams.get("settimana"), nowMs),
  );
  // The week the page opened on stays in the sheet; the choice made in the
  // sheet is the page's own memory, not the person's: nothing is saved.
  const [startKey] = useState(paramWeekKey);
  const [chosenWeek, setChosenWeek] = useState<string | null>(null);
  const weekKey = chosenWeek ?? paramWeekKey;

  const [options, setOptions] = useState<MessageOptions>(DEFAULT_OPTIONS);
  const [draft, setDraft] = useState<MessageOptions>(DEFAULT_OPTIONS);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const { data, retry } = useMessageData(weekKey);
  const loading = data.state === "loading";
  const failed = data.state === "error";
  const disabled = loading || failed;

  const message = useMemo(
    () =>
      data.state === "ready"
        ? buildMessage({
            nestName: data.nestName,
            weekKey,
            events: data.events,
            members: data.members,
            options,
          })
        : null,
    [data, weekKey, options],
  );
  const choices = useMemo(
    () => weekChoices({ startKey, currentKey: todayWeekKey }),
    [startKey, todayWeekKey],
  );
  const currentLabel =
    choices.find((choice) => choice.weekKey === weekKey)?.label ??
    weekChoices({ startKey: weekKey, currentKey: todayWeekKey }).find(
      (choice) => choice.weekKey === weekKey,
    )?.label ??
    "";

  const text = message?.text ?? "";
  const whatsAppHref = `${WHATSAPP_ADDRESS}${encodeURIComponent(text)}`;

  async function copy() {
    if (disabled) return;
    try {
      await navigator.clipboard.writeText(text);
      haptic("conferma");
      setNotice("copied");
    } catch {
      setNotice("failed");
    }
  }

  const blockWhenDisabled = (event: MouseEvent<HTMLAnchorElement>) => {
    if (disabled) event.preventDefault();
  };

  function chooseWeek(key: string) {
    setChosenWeek(key);
    setNotice(null);
    setSheet(null);
    window.history.replaceState(
      null,
      "",
      `/calendario/messaggio?settimana=${key}`,
    );
  }

  const optionRows: {
    key: keyof MessageOptions;
    label: string;
    icon: "backpack" | "car" | "circle-help" | "calendar-days";
  }[] = [
    { key: "kids", label: it.optionKids, icon: "backpack" },
    { key: "rides", label: it.optionRides, icon: "car" },
    { key: "undecided", label: it.optionUndecided, icon: "circle-help" },
    { key: "house", label: it.optionHouse, icon: "calendar-days" },
  ];

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina-desktop pagina-messaggio"
    >
      <div className="messaggio">
        <div className="messaggio__testa">
          <h1 className="t-titolo-pagina">{it.title}</h1>
          <p className="messaggio__sottotitolo">{it.subtitle}</p>
        </div>
        {failed ? (
          <Alert
            variant="errore"
            icon="wifi-off"
            action={
              <Button variant="link" onClick={retry}>
                {baseIt.retry}
              </Button>
            }
          >
            {it.loadFailed}
          </Alert>
        ) : null}
        <div
          className="messaggio__riquadro"
          data-testid="messaggio-testo"
          aria-busy={loading ? true : undefined}
        >
          {loading ? (
            <SkeletonGroup>
              <Skeleton shape="testo" />
              <Skeleton shape="testo-corto" />
              <Skeleton shape="testo" />
              <Skeleton shape="testo" />
            </SkeletonGroup>
          ) : message ? (
            message.lines.map((line, index) =>
              line.length === 0 ? (
                <div
                  key={index}
                  className="messaggio__vuota"
                  aria-hidden="true"
                />
              ) : (
                <p key={index} className="messaggio__riga">
                  {line.map((segment, part) =>
                    segment.bold ? (
                      <strong key={part}>{segment.text}</strong>
                    ) : (
                      <span key={part}>{segment.text}</span>
                    ),
                  )}
                </p>
              ),
            )
          ) : null}
        </div>
        <List>
          <ListRow
            title={it.whatToPut}
            text={optionsSummary(options)}
            icon="sliders-horizontal"
            arrow
            onClick={() => {
              setDraft(options);
              setSheet("options");
            }}
          />
          <ListRow
            title={it.whichWeek}
            text={currentLabel}
            icon="calendar-days"
            arrow
            onClick={() => setSheet("week")}
          />
        </List>
        <p className="messaggio__nota">{it.note}</p>
        {notice === "copied" ? (
          <Alert
            variant="ok"
            action={
              <a
                className="btn-link"
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="btn__testo">{it.openWhatsApp}</span>
              </a>
            }
          >
            {it.copied}
          </Alert>
        ) : null}
        {notice === "failed" ? (
          <Alert variant="errore">{it.copyFailed}</Alert>
        ) : null}
      </div>

      <div className="messaggio__piede">
        <Button variant="link" inactive={disabled} onClick={() => void copy()}>
          {it.copy}
        </Button>
        <a
          className="btn-primary"
          href={whatsAppHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={disabled ? true : undefined}
          onClick={blockWhenDisabled}
        >
          <Icon name="message-circle" />
          <span className="btn__testo">{it.sendWhatsApp}</span>
        </a>
      </div>

      <Sheet
        open={sheet === "options"}
        onClose={() => setSheet(null)}
        title={it.whatToPut}
        footer={
          <Button
            full
            onClick={() => {
              setOptions(draft);
              setNotice(null);
              setSheet(null);
            }}
          >
            {it.done}
          </Button>
        }
      >
        <List className="messaggio__interruttori">
          {optionRows.map((row) => (
            <ListRow
              key={row.key}
              title={row.label}
              icon={row.icon}
              trailing={
                <Toggle
                  checked={draft[row.key]}
                  aria-label={row.label}
                  onChange={(checked) =>
                    setDraft((current) => ({ ...current, [row.key]: checked }))
                  }
                />
              }
            />
          ))}
        </List>
        <div className="messaggio__mai">
          <p className="messaggio__mai-titolo">{it.neverInside}</p>
          <p className="messaggio__nota">{it.neverInsideText}</p>
        </div>
      </Sheet>

      <Sheet
        open={sheet === "week"}
        onClose={() => setSheet(null)}
        title={it.whichWeek}
      >
        <ChoiceGroup
          label={it.whichWeek}
          value={weekKey}
          onChange={chooseWeek}
          options={choices.map((choice) => ({
            value: choice.weekKey,
            title: choice.label,
          }))}
        />
      </Sheet>
    </main>
  );
}

/** The message of the week (`/calendario/messaggio`). The week and the clock are the browser's. */
export function MessagePage() {
  const nowMs = useNowMinute();
  if (nowMs === 0) {
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina pagina-desktop pagina-messaggio"
      >
        <SkeletonGroup className="messaggio">
          <Skeleton shape="titolo" />
          <Skeleton shape="grande" />
        </SkeletonGroup>
      </main>
    );
  }
  return <MessageContent nowMs={nowMs} />;
}
