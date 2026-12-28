"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { KeyedEvent, Member } from "@/components/calendario/model";
import { it as messageIt } from "@/components/settimana-messaggio/messages/it";
import {
  DEFAULT_OPTIONS,
  buildMessage,
  optionsSummary,
  weekChoices,
  type MessageOptions,
} from "@/components/settimana-messaggio/model";
import { useMessageData } from "@/components/settimana-messaggio/useMessageData";
import { Alert } from "@/components/ui/Alert/Alert";
import { useNest } from "@/components/ui/AppFrame/NestProvider";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { Menu } from "@/components/ui/Menu/Menu";
import { Sheet, SheetFooterGroups } from "@/components/ui/Sheet/Sheet";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { Toggle } from "@/components/ui/Toggle/Toggle";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { formatTime } from "@/lib/datetime";
import { haptic } from "@/lib/haptic";
import { t } from "@/lib/i18n";
import { it as baseIt } from "@/lib/i18n/messages/it";
import { it } from "./messages/it";

const WHATSAPP_ADDRESS = "https://wa.me/?text=";

/** The week already read by the page: used when the network is gone. */
export type SavedWeek = {
  weekKey: string;
  events: readonly KeyedEvent[];
  members: readonly Member[];
  readAt: number;
};

const OPTION_ROWS = [
  { key: "kids", label: messageIt.optionKids, icon: "backpack" },
  { key: "rides", label: messageIt.optionRides, icon: "car" },
  { key: "undecided", label: messageIt.optionUndecided, icon: "circle-help" },
  { key: "house", label: messageIt.optionHouse, icon: "calendar-days" },
] as const;

/**
 * «Il messaggio della settimana» as a window over the calendar (§8): same
 * content and rules of the page of the phone; the address does not change.
 */
export function MessageWindow({
  startKey,
  currentKey,
  saved,
  onClose,
}: {
  startKey: string;
  currentKey: string;
  saved: SavedWeek | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const { nestName } = useNest();
  const [weekKey, setWeekKey] = useState(startKey);
  const [options, setOptions] = useState<MessageOptions>(DEFAULT_OPTIONS);
  const [draft, setDraft] = useState<MessageOptions>(DEFAULT_OPTIONS);
  const [choosing, setChoosing] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const changeRef = useRef<HTMLSpanElement>(null);
  const wasChoosing = useRef(false);

  const { data, retry } = useMessageData(weekKey);
  // Only a failure of the network falls back on the week already read.
  const offline =
    data.state === "error" && data.network && saved?.weekKey === weekKey;
  const source = useMemo(
    () =>
      data.state === "ready"
        ? data
        : offline && saved && nestName
          ? { nestName, events: saved.events, members: saved.members }
          : null,
    [data, offline, saved, nestName],
  );
  const loading = data.state === "loading";
  const disabled = !source;

  const message = useMemo(
    () =>
      source
        ? buildMessage({
            nestName: source.nestName,
            weekKey,
            events: source.events,
            members: source.members,
            options,
          })
        : null,
    [source, weekKey, options],
  );
  const text = message?.text ?? "";
  const whatsAppHref = `${WHATSAPP_ADDRESS}${encodeURIComponent(text)}`;
  const choices = weekChoices({ startKey, currentKey });
  const currentLabel =
    choices.find((choice) => choice.weekKey === weekKey)?.label ?? "";

  // Back from «Che cosa mettere» the focus goes to its «Cambia».
  useEffect(() => {
    if (wasChoosing.current && !choosing) {
      changeRef.current?.querySelector("button")?.focus();
    }
    wasChoosing.current = choosing;
  }, [choosing]);

  async function copy() {
    if (disabled) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setCopyFailed(true);
      if (box.current) window.getSelection()?.selectAllChildren(box.current);
      return;
    }
    haptic("conferma");
    onClose();
    toast.showToast({
      text: messageIt.copied,
      action: {
        label: messageIt.openWhatsApp,
        onClick: () => {
          window.open(whatsAppHref, "_blank", "noopener,noreferrer");
        },
      },
    });
  }

  const blockWhenDisabled = (event: MouseEvent<HTMLAnchorElement>) => {
    if (disabled) event.preventDefault();
  };

  const retryButton = (
    <Button variant="link" onClick={retry}>
      {baseIt.retry}
    </Button>
  );

  return (
    <Sheet
      open
      layout="finestra"
      titleAlign="start"
      onClose={onClose}
      onBack={choosing ? () => setChoosing(false) : undefined}
      title={choosing ? messageIt.whatToPut : messageIt.title}
      footer={
        choosing ? (
          <div className="foglio__piede-riga">
            <Button
              full
              onClick={() => {
                setOptions(draft);
                setCopyFailed(false);
                setChoosing(false);
              }}
            >
              {messageIt.done}
            </Button>
          </div>
        ) : (
          <SheetFooterGroups
            start={
              <a
                className="btn-secondary btn--piccolo"
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={disabled ? true : undefined}
                onClick={blockWhenDisabled}
              >
                <Icon name="external-link" />
                <span className="btn__testo">{messageIt.openWhatsApp}</span>
              </a>
            }
          >
            <Button
              small
              icon="copy"
              inactive={disabled}
              onClick={() => void copy()}
            >
              {messageIt.copy}
            </Button>
          </SheetFooterGroups>
        )
      }
      data-testid="messaggio-finestra"
    >
      {choosing ? (
        <>
          <List className="messaggio__interruttori">
            {OPTION_ROWS.map((row) => (
              <ListRow
                key={row.key}
                title={row.label}
                icon={row.icon}
                trailing={
                  <Toggle
                    checked={draft[row.key]}
                    aria-label={row.label}
                    onChange={(checked) =>
                      setDraft((current) => ({
                        ...current,
                        [row.key]: checked,
                      }))
                    }
                  />
                }
              />
            ))}
          </List>
          <div className="messaggio__mai">
            <p className="messaggio__mai-titolo">{messageIt.neverInside}</p>
            <p className="messaggio__nota">{messageIt.neverInsideText}</p>
          </div>
        </>
      ) : (
        <div className="messaggio">
          <p className="messaggio__sottotitolo">{messageIt.subtitle}</p>
          {offline && saved ? (
            <Alert variant="errore" icon="wifi-off" action={retryButton}>
              {t(it.offlineMessage, { time: formatTime(saved.readAt) })}
            </Alert>
          ) : data.state === "error" ? (
            <Alert variant="errore" icon="wifi-off" action={retryButton}>
              {messageIt.loadFailed}
            </Alert>
          ) : null}
          <div
            ref={box}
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
            ) : (
              message?.lines.map((line, index) =>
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
            )}
          </div>
          {copyFailed ? <Alert variant="errore">{it.copyFailed}</Alert> : null}
          <List>
            <ListRow
              title={messageIt.whatToPut}
              text={optionsSummary(options)}
              icon="sliders-horizontal"
              trailing={
                <span ref={changeRef}>
                  <Button
                    variant="link"
                    aria-label={it.changeWhat}
                    onClick={() => {
                      setDraft(options);
                      setChoosing(true);
                    }}
                  >
                    {it.change}
                  </Button>
                </span>
              }
            />
            <ListRow
              title={messageIt.whichWeek}
              text={currentLabel}
              icon="calendar-days"
              trailing={
                <Menu
                  type="radio"
                  alignEnd
                  label={it.change}
                  aria-label={it.changeWeek}
                  menuLabel={messageIt.whichWeek}
                  buttonClassName="btn-link"
                  onSelect={(key) => {
                    setWeekKey(key);
                    setCopyFailed(false);
                  }}
                  items={choices.map((choice) => ({
                    key: choice.weekKey,
                    label: choice.label,
                    checked: choice.weekKey === weekKey,
                  }))}
                />
              }
            />
          </List>
          <p className="messaggio__nota">{messageIt.note}</p>
        </div>
      )}
    </Sheet>
  );
}
