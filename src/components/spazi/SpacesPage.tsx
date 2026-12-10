"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { List, ListRow } from "@/components/ui/List/List";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { Tile, TileGrid } from "@/components/ui/Tile/Tile";
import { hasAppRoute } from "@/lib/app-routes";
import { useShellLayout } from "@/lib/breakpoints";
import { yourNest } from "@/lib/brand";
import { it as shared } from "@/lib/i18n/messages/it";
import {
  SPACE_CATALOG,
  TILE_COUNT,
  buildSpacesView,
  type SpaceItem,
  type SpacesRead,
} from "./model";
import { readSpaces } from "./read";
import { it } from "./messages/it";

const EMPTY: SpacesRead = { ok: true, pets: [], children: [] };

// The spaces whose page exists: decided once, from the explicit list of routes.
const ROUTES = SPACE_CATALOG.filter((entry) => hasAppRoute(entry.href)).map(
  (entry) => entry.href,
);
const WANT = {
  pets: ROUTES.includes("/animali"),
  children: ROUTES.includes("/liste-dei-desideri"),
};
// Nothing to read until a space that needs the Nest has its page.
const NEEDS_READ = WANT.pets || WANT.children;

function Rows({ items }: { items: SpaceItem[] }) {
  return (
    <List flush>
      {items.map((space) => (
        <ListRow
          key={space.id}
          href={space.href}
          icon={space.icon}
          title={space.name}
          text={space.line ?? undefined}
          arrow
        />
      ))}
    </List>
  );
}

function NestRow() {
  return (
    <nav aria-label={yourNest()}>
      <List flush>
        <ListRow
          href="/nest"
          icon="house"
          title={yourNest()}
          text={shared.shell.yourNestHint}
          arrow
        />
      </List>
    </nav>
  );
}

/** Spazi: tiles and rows of the spaces that exist, then «Il tuo Nest». */
export function SpacesPage() {
  const layout = useShellLayout();
  const computer = layout !== "telefono";
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    NEEDS_READ ? "loading" : "ready",
  );
  const [read, setRead] = useState<SpacesRead>(EMPTY);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(() => readSpaces(WANT), []);

  useEffect(() => {
    if (!NEEDS_READ) return;
    let cancelled = false;
    void load().then((result) => {
      if (cancelled) return;
      setRead(result);
      setStatus(result.ok ? "ready" : "error");
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    const result = await load();
    setRead(result);
    setStatus(result.ok ? "ready" : "error");
    setRetrying(false);
    // The button is gone when the read worked: the focus goes to the page.
    if (result.ok) headingRef.current?.focus();
  }

  const view = buildSpacesView({
    routes: ROUTES,
    read: status === "error" ? { ok: false } : read,
  });
  const heading = (
    <h1
      ref={headingRef}
      tabIndex={-1}
      className="visivamente-nascosto h1-pagina-solo-largo"
    >
      {shared.shell.spaces}
    </h1>
  );

  // ---- Loading: the intro and the shape of what comes, «Il tuo Nest» now.
  if (status === "loading") {
    const tiles = Math.min(TILE_COUNT, ROUTES.length);
    const rows = ROUTES.length - tiles;
    return (
      <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
        {heading}
        <p className="t-corpo t-secondario">{it.intro}</p>
        <SkeletonGroup aria-live="polite">
          <TileGrid columns={4} tall>
            {Array.from({ length: tiles }, (_, index) => (
              <Skeleton key={index} shape="scheda" />
            ))}
          </TileGrid>
          {rows > 0 ? (
            <div>
              {Array.from({ length: rows }, (_, index) => (
                <Skeleton key={index} shape="riga" />
              ))}
            </div>
          ) : null}
        </SkeletonGroup>
        {computer ? null : <NestRow />}
      </main>
    );
  }

  const hasTiles = view.tiles.length > 0;
  const hasRows = view.rows.length > 0;
  const note = view.note ? (
    <p className="t-corpo t-secondario">{view.note}</p>
  ) : null;
  const alert = view.failed ? (
    <Alert
      variant="errore"
      icon="wifi-off"
      action={
        <Button variant="link" loading={retrying} onClick={() => void retry()}>
          {it.retry}
        </Button>
      }
    >
      {it.updateFailed}
    </Alert>
  ) : null;

  // ---- Nothing to show: only «Il tuo Nest» (the only way into the Nest on
  // the phone, and on a computer the page would be empty).
  if (view.state === "none") {
    return (
      <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
        {heading}
        {computer ? (
          <div className="colonne colonne--due">
            <div className="colonna">
              <NestRow />
            </div>
          </div>
        ) : (
          <NestRow />
        )}
      </main>
    );
  }

  const tiles = hasTiles ? (
    <div role="group" aria-label={it.mainList}>
      <TileGrid columns={4} tall>
        {view.tiles.map((space) => (
          <Tile
            key={space.id}
            href={space.href}
            icon={space.icon}
            title={space.name}
            line={space.line ?? undefined}
          />
        ))}
      </TileGrid>
    </div>
  ) : null;

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      {heading}
      {alert}
      {view.intro ? <p className="t-corpo t-secondario">{it.intro}</p> : null}
      {tiles}
      {computer ? (
        hasRows || note ? (
          <div className="colonne colonne--due">
            <div className="colonna">
              {hasRows ? (
                <section className="sezione">
                  {hasTiles ? (
                    <div className="sezione__testa">
                      <h2 className="sezione__titolo">{it.others}</h2>
                    </div>
                  ) : null}
                  <Rows items={view.rows} />
                </section>
              ) : null}
              {note}
            </div>
          </div>
        ) : null
      ) : (
        <>
          {hasRows ? <Rows items={view.rows} /> : null}
          {note}
          <NestRow />
        </>
      )}
    </main>
  );
}
