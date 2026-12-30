"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icon/Icon";
import { List } from "@/components/ui/List/List";
import { takeSearchFromApp } from "./from-app";
import { it } from "./messages/it";
import { GROUP_ORDER, groupTitle } from "./model";
import {
  AddRows,
  FilterChips,
  LoadingRows,
  NoResults,
  RecentsSection,
  SearchField,
  SearchProblem,
  WindowNote,
} from "./Parts";
import { PageRow } from "./Rows";
import {
  useSearchController,
  type SearchController,
} from "./useSearchController";

function ResultGroups({ ctrl }: { ctrl: SearchController }) {
  const kinds = ctrl.filter === "all" ? GROUP_ORDER : [ctrl.filter];
  return (
    <div className="ricerca__gruppi entra-dissolvenza">
      {kinds.map((kind) => {
        const rows = ctrl.groups[kind];
        if (rows.length === 0) return null;
        return (
          <section
            className="gruppo-righe"
            key={kind}
            data-testid={`ricerca-gruppo-${kind}`}
          >
            <h2 className="titoletto-gruppo">
              {groupTitle(kind, ctrl.filter, rows.length)}
            </h2>
            <List flush>
              {rows.map((row) => (
                <PageRow key={row.key} row={row} ctrl={ctrl} />
              ))}
            </List>
          </section>
        );
      })}
    </div>
  );
}

function Nothing({ ctrl }: { ctrl: SearchController }) {
  return (
    <>
      <NoResults ctrl={ctrl} />
      <AddRows ctrl={ctrl} />
    </>
  );
}

function Body({ ctrl }: { ctrl: SearchController }) {
  const { phase, filter, counts } = ctrl;

  if (phase === "idle") {
    return (
      <>
        <FilterChips ctrl={ctrl} counts={false} />
        <RecentsSection ctrl={ctrl} />
        <WindowNote />
      </>
    );
  }
  // While loading, failing or offline the chips stay, without numbers.
  if (phase === "loading") {
    return (
      <>
        <FilterChips ctrl={ctrl} counts={false} />
        <div className="ricerca__gruppi">
          <LoadingRows />
        </div>
      </>
    );
  }
  if (phase === "error") {
    return (
      <>
        <FilterChips ctrl={ctrl} counts={false} />
        <SearchProblem ctrl={ctrl} offline={false} />
      </>
    );
  }
  if (phase === "offline") {
    // The notice first, then what is already in the browser.
    return (
      <>
        <FilterChips ctrl={ctrl} counts={false} />
        <SearchProblem ctrl={ctrl} offline />
        <RecentsSection ctrl={ctrl} />
      </>
    );
  }

  // Answer received. Nothing at all with «Tutto»: no chips.
  if (counts.all === 0 && filter === "all") return <Nothing ctrl={ctrl} />;
  return (
    <>
      <FilterChips ctrl={ctrl} counts />
      {filter !== "all" && counts[filter] === 0 ? (
        <Nothing ctrl={ctrl} />
      ) : (
        <>
          <ResultGroups ctrl={ctrl} />
          <WindowNote />
        </>
      )}
    </>
  );
}

/**
 * The search as a page, on the phone (issue #40, redrawn by #544): the arrow
 * «Indietro» above the field, no bottom navigation, and the filter chips scroll
 * sideways. The arrow is drawn here and not by the frame: the search is loaded
 * as a page of its own, so the frame does not know there is a page behind.
 */
export function SearchPage() {
  const router = useRouter();
  // An app page is behind this one, and the arrow goes back to it.
  const fromApp = useRef(false);
  useEffect(() => {
    if (takeSearchFromApp()) fromApp.current = true;
  }, []);

  const close = useCallback(() => {
    if (fromApp.current) router.back();
    else router.replace("/oggi");
  }, [router]);

  const { ctrl, inputRef } = useSearchController({
    mode: "page",
    onClose: close,
    // Aggiungi opens over the search: closed without saving, the search is
    // still there.
    addByReplace: () => false,
  });

  return (
    <>
      <header className="testata testata--dettaglio" data-testid="testata">
        <Link
          href="/oggi"
          className="btn-freccia"
          aria-label={it.back}
          onClick={(event) => {
            event.preventDefault();
            close();
          }}
        >
          <Icon name="arrow-left" size="l" />
        </Link>
      </header>
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina ricerca"
        data-testid="ricerca-pagina"
      >
        <h1 className="visivamente-nascosto">{it.field}</h1>
        <SearchField
          ctrl={ctrl}
          inputRef={inputRef}
          end={
            ctrl.text !== "" ? (
              <button
                type="button"
                className="campo-ricerca__svuota"
                aria-label={it.clear}
                onClick={() => {
                  ctrl.setText("");
                  inputRef.current?.focus();
                }}
              >
                <Icon name="circle-x" />
              </button>
            ) : null
          }
          onSubmit={() => {
            // Enter saves the search and closes the keyboard.
            if (ctrl.phase === "ready" && ctrl.counts.all > 0) ctrl.remember();
            inputRef.current?.blur();
          }}
        />
        <p
          className="visivamente-nascosto"
          role="status"
          data-testid="ricerca-annuncio"
        >
          {ctrl.announcement}
        </p>
        <Body ctrl={ctrl} />
      </main>
    </>
  );
}
