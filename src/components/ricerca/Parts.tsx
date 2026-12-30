"use client";

import {
  useEffect,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Chip, ChipGroup } from "@/components/ui/Chip/Chip";
import { cx } from "@/components/ui/cx";
import { Icon, type IconName } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { t } from "@/lib/i18n";
import { SEARCH_MAX_TEXT_LENGTH } from "@/lib/search-household";
import { it } from "./messages/it";
import { emptyTitle, filterKeys, type FilterKey } from "./model";
import type { SearchController } from "./useSearchController";

const FILTER_ICONS: Record<Exclude<FilterKey, "all">, IconName> = {
  event: "calendar",
  shopping_item: "shopping-cart",
  todo: "list-checks",
  deadline: "alarm-clock",
  person: "users",
};

/** The field with the lens; `end` is the ⓧ (mobile) or the «esc» sign. */
export function SearchField({
  ctrl,
  inputRef,
  end,
  combobox,
  onKeyDown,
  onSubmit,
}: {
  ctrl: SearchController;
  inputRef: RefObject<HTMLInputElement | null>;
  end: ReactNode;
  /** Palette: the field is a combobox over the list the arrows move in */
  combobox?: {
    expanded: boolean;
    controls: string | undefined;
    activeDescendant: string | undefined;
  };
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  onSubmit?: () => void;
}) {
  const fieldId = `${ctrl.uid}-campo`;
  return (
    <form
      className="campo-ricerca"
      role="search"
      data-testid="ricerca-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
    >
      <Icon name="search" />
      <label className="visivamente-nascosto" htmlFor={fieldId}>
        {it.field}
      </label>
      {/* No `name`: before the page is ready a submit would put the text in the address. */}
      <input
        ref={inputRef}
        id={fieldId}
        className="campo-ricerca__input"
        type="search"
        placeholder={it.field}
        value={ctrl.text}
        maxLength={SEARCH_MAX_TEXT_LENGTH}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        role={combobox ? "combobox" : undefined}
        aria-autocomplete={combobox ? "list" : undefined}
        aria-expanded={combobox ? combobox.expanded : undefined}
        aria-controls={combobox?.controls}
        aria-activedescendant={combobox?.activeDescendant}
        onChange={(event) =>
          ctrl.setText(event.target.value.slice(0, SEARCH_MAX_TEXT_LENGTH))
        }
        onKeyDown={onKeyDown}
      />
      {end}
    </form>
  );
}

/**
 * Filter chips (mobile). With `counts` every chip with results has its number,
 * from the highest; without (before typing, loading, failure) no numbers.
 */
export function FilterChips({
  ctrl,
  counts,
}: {
  ctrl: SearchController;
  counts: boolean;
}) {
  const { filter } = ctrl;
  const keys = filterKeys(counts ? ctrl.counts : null, filter);
  // Order and numbers of the chips: both move the chosen one along the row.
  const row = keys
    .map((key) => (counts ? `${key}:${ctrl.counts[key]}` : key))
    .join();
  // The chip chosen comes into view if the row scrolls.
  useEffect(() => {
    document
      .querySelector<HTMLElement>(
        '[data-testid="ricerca-filtri"] [aria-pressed="true"]',
      )
      ?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
  }, [filter, row]);

  return (
    <div className="ricerca__filtri">
      <ChipGroup
        scroll
        aria-label={it.filters.label}
        data-testid="ricerca-filtri"
      >
        {keys.map((key) => (
          <Chip
            key={key}
            pressed={filter === key}
            leading={
              key === "all" ? undefined : <Icon name={FILTER_ICONS[key]} />
            }
            count={
              counts && ctrl.counts[key] > 0 ? ctrl.counts[key] : undefined
            }
            onClick={() => ctrl.setFilter(key)}
          >
            {it.filters[key]}
          </Chip>
        ))}
      </ChipGroup>
    </div>
  );
}

/** «Cancella»: the name says what it clears, and starts with the visible word. */
export function ClearRecentsButton({ ctrl }: { ctrl: SearchController }) {
  return (
    <Button
      variant="link"
      aria-label={it.recents.clearName}
      onClick={ctrl.clearRecents}
    >
      {it.recents.clear}
    </Button>
  );
}

/** «Ricerche recenti» on mobile: buttons that write the text again. */
export function RecentsSection({ ctrl }: { ctrl: SearchController }) {
  if (ctrl.recents.length === 0) return null;
  return (
    <section className="ricerca__recenti" data-testid="ricerca-recenti">
      <div className="ricerca__testa-recenti">
        <h2 className="titoletto-gruppo">{it.recents.title}</h2>
        <ClearRecentsButton ctrl={ctrl} />
      </div>
      <List flush>
        {ctrl.recents.map((recent) => (
          <ListRow
            key={recent}
            icon="history"
            title={recent}
            onClick={() => ctrl.setTextNow(recent)}
          />
        ))}
      </List>
    </section>
  );
}

/** How far back the search goes. */
export function WindowNote() {
  return <p className="ricerca__nota">{it.window}</p>;
}

/** Two rows in the shape of the results to come. */
export function LoadingRows({ compact }: { compact?: boolean }) {
  return (
    <SkeletonGroup
      aria-live="polite"
      data-testid="ricerca-caricamento"
      className={cx("scheletro-righe", compact && "scheletro-righe--compatte")}
    >
      {[0, 1].map((row) => (
        <div className="scheletro-righe__riga" key={row}>
          <Skeleton shape="cerchio" className="scheletro-righe__cerchio" />
          <div className="scheletro-righe__barre">
            <Skeleton className="scheletro-righe__barra" />
            {compact ? null : (
              <Skeleton className="scheletro-righe__barra scheletro-righe__barra--nota" />
            )}
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}

/**
 * «Nessun risultato»: what was looked for and where. On mobile it has the two
 * «Aggiungi …» below; in the palette they are options of the list.
 */
export function NoResults({
  ctrl,
  compact,
}: {
  ctrl: SearchController;
  compact?: boolean;
}) {
  const inFilter = ctrl.filter !== "all" && ctrl.counts.all > 0;
  return (
    <div
      className="vuoto-nudo vuoto-nudo--corpo ricerca__vuoto"
      data-testid="ricerca-vuoto"
    >
      <Icon
        name="search"
        size={compact ? "l" : "xl"}
        className="vuoto-nudo__icona"
      />
      <h2 className="vuoto-nudo__titolo">
        {emptyTitle(ctrl.shownText, inFilter ? ctrl.filter : "all")}
      </h2>
      <p className="vuoto-nudo__testo">{it.empty.text}</p>
    </div>
  );
}

/** The two ways to create what was not found (mobile). */
export function AddRows({ ctrl }: { ctrl: SearchController }) {
  return (
    <List flush className="ricerca__aggiungi">
      <ListRow
        icon="circle-plus"
        title={t(it.empty.addTodo, { text: ctrl.shownText })}
        onClick={() => ctrl.goAdd("da-fare")}
        data-testid="ricerca-azione-da-fare"
      />
      <ListRow
        icon="calendar"
        title={t(it.empty.addEvent, { text: ctrl.shownText })}
        onClick={() => ctrl.goAdd("impegno")}
        data-testid="ricerca-azione-impegno"
      />
    </List>
  );
}

/** The search failed or the connection is down: the notice and «Riprova». */
export function SearchProblem({
  ctrl,
  offline,
}: {
  ctrl: SearchController;
  offline: boolean;
}) {
  return (
    <div
      className="ricerca__avviso"
      data-testid={offline ? "ricerca-offline" : "ricerca-errore"}
    >
      <Alert
        variant="errore"
        icon={offline ? "wifi-off" : undefined}
        action={
          <Button variant="link" loading={ctrl.retrying} onClick={ctrl.retry}>
            {it.retry}
          </Button>
        }
      >
        {offline ? it.offline : it.error}
      </Alert>
    </div>
  );
}
