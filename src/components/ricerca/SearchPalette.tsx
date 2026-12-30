"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { cx } from "@/components/ui/cx";
import { Icon, type IconName } from "@/components/ui/Icon/Icon";
import { useAnimatedClose } from "@/components/ui/overlay";
import { t } from "@/lib/i18n";
import type { AddTextHandoff } from "@/lib/add-text-handoff";
import { it } from "./messages/it";
import { GROUP_ORDER } from "./model";
import {
  ClearRecentsButton,
  LoadingRows,
  NoResults,
  SearchField,
  SearchProblem,
  WindowNote,
} from "./Parts";
import { PaletteRow } from "./Rows";
import {
  useSearchController,
  type SearchController,
} from "./useSearchController";

/** Recent searches, before anything is typed. */
function IdleContent({ ctrl }: { ctrl: SearchController }) {
  const recentsTitle = `${ctrl.uid}-recenti-titolo`;
  if (ctrl.recents.length === 0) return null;
  return (
    <section className="palette__gruppo" data-testid="ricerca-recenti">
      <div className="ricerca__testa-recenti">
        <h2 className="palette__gruppo-titolo" id={recentsTitle}>
          {it.recents.title}
        </h2>
        <ClearRecentsButton ctrl={ctrl} />
      </div>
      <ul
        className="lista"
        role="listbox"
        id={`${ctrl.uid}-recenti`}
        aria-labelledby={recentsTitle}
      >
        {ctrl.recents.map((recent, index) => {
          const key = `recent-${index}`;
          const selected = ctrl.activeKey === key;
          return (
            <li role="presentation" key={key}>
              <button
                type="button"
                role="option"
                aria-selected={selected}
                id={ctrl.itemId(key)}
                tabIndex={-1}
                className={cx(
                  "riga-lista",
                  "riga-lista--cliccabile",
                  selected && "is-selezionata",
                )}
                onClick={() => ctrl.setTextNow(recent)}
                onMouseMove={() => {
                  if (!selected) ctrl.select(key);
                }}
              >
                <span className="icona-riquadro">
                  <Icon name="history" />
                </span>
                <span className="riga-lista__testo">
                  <span className="riga-lista__titolo">{recent}</span>
                </span>
                {selected ? (
                  <kbd className="kbd" aria-hidden="true">
                    ↵
                  </kbd>
                ) : (
                  <Icon name="arrow-up-left" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** «Aggiungi …»: an option of the list, with or without results. */
function AddOption({
  ctrl,
  optionKey,
  type,
  icon,
  label,
  testId,
}: {
  ctrl: SearchController;
  optionKey: string;
  type: AddTextHandoff["type"];
  icon: IconName;
  label: string;
  testId: string;
}) {
  const selected = ctrl.activeKey === optionKey;
  return (
    <li role="presentation">
      <button
        type="button"
        className={cx(
          "riga-lista",
          "riga-lista--cliccabile",
          selected && "is-selezionata",
        )}
        role="option"
        aria-selected={selected}
        id={ctrl.itemId(optionKey)}
        tabIndex={-1}
        onClick={() => ctrl.goAdd(type)}
        onMouseMove={() => {
          if (!selected) ctrl.select(optionKey);
        }}
        data-testid={testId}
      >
        <span className="icona-riquadro">
          <Icon name={icon} />
        </span>
        <span className="riga-lista__testo">
          <span className="riga-lista__titolo">{label}</span>
        </span>
        {selected ? (
          <kbd className="kbd" aria-hidden="true">
            ↵
          </kbd>
        ) : null}
      </button>
    </li>
  );
}

function AddOptions({ ctrl }: { ctrl: SearchController }) {
  const text = ctrl.shownText;
  return (
    <>
      <AddOption
        ctrl={ctrl}
        optionKey="add-todo"
        type="da-fare"
        icon="circle-plus"
        label={t(it.empty.addTodo, { text })}
        testId="ricerca-azione-da-fare"
      />
      <AddOption
        ctrl={ctrl}
        optionKey="add-event"
        type="impegno"
        icon="calendar"
        label={t(it.empty.addEvent, { text })}
        testId="ricerca-azione-impegno"
      />
    </>
  );
}

/** Groups of results and the last one, «Azioni». */
function ResultsList({ ctrl }: { ctrl: SearchController }) {
  return (
    <div
      className="ricerca__elenco entra-dissolvenza"
      role="listbox"
      aria-label={it.results}
      id={`${ctrl.uid}-risultati`}
    >
      {GROUP_ORDER.map((kind) => {
        const rows = ctrl.groups[kind];
        if (rows.length === 0) return null;
        const titleId = `${ctrl.uid}-gruppo-${kind}`;
        return (
          <div
            className="palette__gruppo"
            role="group"
            aria-labelledby={titleId}
            key={kind}
            data-testid={`ricerca-gruppo-${kind}`}
          >
            <p className="palette__gruppo-titolo" id={titleId}>
              {it.groups[kind]}
            </p>
            <ul className="lista" role="presentation">
              {rows.map((row) => (
                <PaletteRow key={row.key} row={row} ctrl={ctrl} />
              ))}
            </ul>
          </div>
        );
      })}
      <div
        className="palette__gruppo"
        role="group"
        aria-labelledby={`${ctrl.uid}-gruppo-azioni`}
        data-testid="ricerca-gruppo-azioni"
      >
        <p className="palette__gruppo-titolo" id={`${ctrl.uid}-gruppo-azioni`}>
          {it.groups.actions}
        </p>
        <ul className="lista" role="presentation">
          <AddOptions ctrl={ctrl} />
        </ul>
      </div>
    </div>
  );
}

function tabbables(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>("input, button, a[href]"),
  ).filter(
    (element) =>
      element.getAttribute("tabindex") !== "-1" &&
      !element.hasAttribute("disabled"),
  );
}

/**
 * The search as a palette, from 1024 px (issue #40): a dialog over the page
 * with a veil. The focus stays in the field; the arrows move a selection
 * among the rows (`aria-activedescendant`), ↵ opens it, Esc closes.
 */
export function SearchPalette({ direct }: { direct: boolean }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const leaving = useRef(false);

  // The element that had the focus (the lens) gets it back when the palette
  // closes. Declared before the controller, whose effect moves the focus.
  useEffect(() => {
    const active = document.activeElement;
    opener.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    return () => {
      if (!leaving.current) return;
      const target = direct
        ? document.getElementById("contenuto")
        : opener.current;
      if (target && document.contains(target)) target.focus();
    };
  }, [direct]);

  const leave = useCallback(() => {
    leaving.current = true;
    // Opened from a page: back to it. Opened by address: Today.
    if (direct) router.replace("/oggi");
    else router.back();
  }, [direct, router]);
  const { closing, requestClose } = useAnimatedClose(leave);

  const { ctrl, inputRef } = useSearchController({
    mode: "palette",
    onClose: requestClose,
    addByReplace: () => !direct,
  });

  if (typeof document === "undefined") return null;

  const { phase } = ctrl;
  const results = phase === "ready" && ctrl.counts.all > 0;
  const nothing = phase === "ready" && !results;
  // Offline keeps the recent searches under the notice.
  const idle = phase === "idle" || phase === "offline";
  const listIds = results
    ? `${ctrl.uid}-risultati`
    : nothing
      ? `${ctrl.uid}-azioni`
      : idle && ctrl.recents.length > 0
        ? `${ctrl.uid}-recenti`
        : undefined;

  const onFieldKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      ctrl.move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      ctrl.move(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      ctrl.activateSelected();
    }
  };

  const onDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const root = dialogRef.current;
    if (!root) return;
    // Control+K / Command+K with the palette open: nothing, and not the
    // browser's own shortcut.
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      event.stopPropagation();
      inputRef.current?.focus();
      return;
    }
    if (event.key !== "Tab") return;
    const items = tabbables(root);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (!root.contains(active)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  // A click on a bare part of the palette keeps the focus in the field.
  const onDialogMouseDown = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (!target.closest("button, a, input")) event.preventDefault();
  };

  return createPortal(
    <>
      <div
        className={cx("velo", closing && "is-uscita")}
        onClick={requestClose}
        aria-hidden="true"
        data-testid="velo"
      />
      <div
        ref={dialogRef}
        className={cx(
          "modale",
          "modale--singola",
          "palette",
          closing && "is-uscita",
        )}
        role="dialog"
        aria-modal="true"
        aria-label={it.field}
        data-testid="ricerca-palette"
        onKeyDown={onDialogKeyDown}
        onMouseDown={onDialogMouseDown}
      >
        <SearchField
          ctrl={ctrl}
          inputRef={inputRef}
          end={
            <kbd className="kbd" aria-hidden="true">
              {it.escKey}
            </kbd>
          }
          combobox={{
            expanded: ctrl.items.length > 0,
            controls: listIds,
            activeDescendant:
              ctrl.activeKey !== null ? ctrl.itemId(ctrl.activeKey) : undefined,
          }}
          onKeyDown={onFieldKeyDown}
        />
        <p
          className="visivamente-nascosto"
          role="status"
          data-testid="ricerca-annuncio"
        >
          {ctrl.announcement}
        </p>
        <div className="palette__risultati">
          {phase === "loading" ? <LoadingRows compact /> : null}
          {phase === "error" || phase === "offline" ? (
            <SearchProblem ctrl={ctrl} offline={phase === "offline"} />
          ) : null}
          {idle ? <IdleContent ctrl={ctrl} /> : null}
          {nothing ? (
            <>
              <NoResults ctrl={ctrl} compact />
              <ul
                className="lista"
                role="listbox"
                aria-label={it.groups.actions}
                id={`${ctrl.uid}-azioni`}
              >
                <AddOptions ctrl={ctrl} />
              </ul>
            </>
          ) : null}
          {results ? <ResultsList ctrl={ctrl} /> : null}
          {phase === "idle" || results ? <WindowNote /> : null}
        </div>
        <div className="palette__piede">
          <span>
            <kbd className="kbd">↑</kbd>
            <kbd className="kbd">↓</kbd>
            {it.foot.scroll}
          </span>
          <span>
            <kbd className="kbd">↵</kbd>
            {it.foot.open}
          </span>
          <span>
            <kbd className="kbd">{it.escKey}</kbd>
            {it.foot.close}
          </span>
        </div>
      </div>
    </>,
    document.body,
  );
}
