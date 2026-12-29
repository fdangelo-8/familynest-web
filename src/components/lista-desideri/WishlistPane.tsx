"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/Alert/Alert";
import { BarAction } from "@/components/ui/AppFrame/BarAction";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { Chip, ChipGroup } from "@/components/ui/Chip/Chip";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { List, ListRow } from "@/components/ui/List/List";
import { PageError } from "@/components/ui/PageError/PageError";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { toDayKey } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { AddIdeaSheet } from "./AddIdeaSheet";
import { it } from "./messages/it";
import {
  MAX_IDEAS,
  buildPills,
  defaultOccasion,
  emptySubtitle,
  ideaIcon,
  ideaLine,
  itemsOf,
  newLinkOccasion,
  occasionOfSlug,
  occasionSlug,
  subtitleOf,
  type Occasion,
} from "./model";
import { ShareSheet } from "./ShareSheet";
import type { Wishlist } from "./useWishlist";
import { WishlistSkeleton } from "./WishlistSkeleton";

type Sheet = "add" | "share";

/**
 * Where the focus goes once the list is on screen again: «Idee regalo» (after
 * an idea was eliminated or received), the row of an idea (the panel closed)
 * or the row that is new (an idea was added; `known` are the ids from before).
 */
export type FocusRequest =
  /** `onlyIfLost`: not when something else already has the focus */
  | { kind: "ideas"; onlyIfLost?: boolean }
  | { kind: "row"; id: string }
  | { kind: "new"; known: ReadonlySet<string> };

/** A place for one focus request that outlives the page of an idea. */
export type FocusRequests = {
  set: (request: FocusRequest) => void;
  take: () => FocusRequest | null;
  peek: () => FocusRequest | null;
};

export function useFocusRequests(): FocusRequests {
  const box = useRef<FocusRequest | null>(null);
  return useMemo(
    () => ({
      set: (request) => {
        box.current = request;
      },
      peek: () => box.current,
      take: () => {
        const request = box.current;
        box.current = null;
        return request;
      },
    }),
    [],
  );
}

/** `?occasione=` of the address, without a new entry in the history (#548). */
function writeOccasion(occasion: Occasion) {
  const url = new URL(window.location.href);
  url.searchParams.set("occasione", occasionSlug(occasion));
  // `null` state: Next copies its own entries into it and updates
  // `useSearchParams`; passing `history.state` back would make it skip both.
  window.history.replaceState(null, "", url);
}

/** The test id of the link of an idea: where the focus goes. */
const rowTestId = (id: string) => `idea-${id}`;

/**
 * The list of one child (A15 #548, part 2): head, pills of the occasions,
 * «Idee regalo» and the ideas; on the phone it is the page, on a computer the
 * right column. It owns the actions of the page in the bars («Condividi»,
 * «Nuova idea») and the sheets. The list is read by the page, in the browser.
 */
export function WishlistPane({
  wishlist,
  childId,
  computer,
  alone = false,
  alsoRetry,
  ideaId = null,
  focusRequest,
  onChanged,
}: {
  wishlist: Wishlist;
  childId: string;
  computer: boolean;
  /** Alone in the page (no columns): a read error is the h1 of the page */
  alone?: boolean;
  /** Another read to run again together with this one («Riprova») */
  alsoRetry?: () => Promise<unknown>;
  /** The idea open in the panel (computer): its row is the current one */
  ideaId?: string | null;
  /** Where the focus goes once the list is shown (set by the page of the idea) */
  focusRequest?: FocusRequests;
  /** An idea was added or the link changed: the page may read other counts again */
  onChanged?: () => void;
}) {
  const { status, data } = wishlist;
  const ready = status === "ready" && data !== null;
  const { showToast } = useToast();
  // The pill is in the address (`?occasione=`), so the arrow of an idea, a
  // reload and the panel closing keep it.
  const fromAddress = occasionOfSlug(useSearchParams().get("occasione"));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const ideasRef = useRef<HTMLHeadingElement>(null);

  // The focus the page of an idea asked for, once the list is on screen and
  // no sheet is closing (a sheet gives the focus back to its opener).
  const itemsNow = data?.items;
  useEffect(() => {
    const request = focusRequest?.peek();
    if (!request || !ready || sheet !== null) return;
    let target: HTMLElement | null = null;
    if (request.kind === "ideas") {
      target = ideasRef.current;
    } else if (request.kind === "row") {
      target = document.querySelector<HTMLElement>(
        `[data-testid="${rowTestId(request.id)}"]`,
      );
    } else {
      const added = itemsNow?.find((item) => !request.known.has(item.id));
      if (!added) return;
      target = document.querySelector<HTMLElement>(
        `[data-testid="${rowTestId(added.id)}"]`,
      );
    }
    if (!target) return;
    focusRequest?.take();
    const onlyIfLost = request.kind === "ideas" && request.onlyIfLost;
    requestAnimationFrame(() => {
      if (onlyIfLost && document.activeElement !== document.body) return;
      target.focus();
    });
  });

  const today = data ? toDayKey(data.readAt) : "";
  const pills = data ? buildPills(data.child.birthDate, today) : [];
  const hasIdeas = data ? data.items.length > 0 : false;
  // «Condividi» needs an idea, or a link that is on and must be turned off.
  const canShare = hasIdeas || (data !== null && data.linkOccasion !== null);

  const openAdd = () => {
    if (data && data.items.length >= MAX_IDEAS) {
      showToast({ text: it.limit, icon: null });
      return;
    }
    setSheet("add");
  };

  const handleRetry = async () => {
    // Once the error is gone the focus goes to the ideas, when they are on
    // screen: asked before reading, so no render can come before the request.
    focusRequest?.set({ kind: "ideas" });
    const [ok] = await Promise.all([wishlist.retry(), alsoRetry?.()]);
    if (!ok) focusRequest?.take();
  };

  const bars = (
    <>
      {canShare && data ? (
        <BarAction
          icon="share"
          text={computer ? it.shareComputer : it.share}
          label={it.shareComputer}
          aria-haspopup="dialog"
          onClick={() => setSheet("share")}
        />
      ) : null}
      {computer ? (
        <BarAction
          variant="primary"
          icon="plus"
          label={it.newIdea}
          shortcut
          aria-haspopup="dialog"
          inactive={!ready}
          onClick={openAdd}
        />
      ) : null}
    </>
  );

  if (status === "loading") {
    return (
      <>
        {bars}
        <WishlistSkeleton computer={computer} />
      </>
    );
  }

  if (!ready || !data) {
    return (
      <>
        {bars}
        <PageError
          headingLevel={computer && !alone ? 2 : 1}
          title={it.errorTitle}
          text={it.errorText}
          retrying={wishlist.retrying}
          onRetry={() => void handleRetry()}
        />
      </>
    );
  }

  const name = data.child.name;
  // The pill of the address; with an idea open and no pill in the address, the
  // one of the idea; if that pill does not exist, the nearest.
  const wanted =
    fromAddress ??
    (ideaId
      ? (data.items.find((item) => item.id === ideaId)?.occasion ?? null)
      : null);
  const chosen: Occasion = pills.some((pill) => pill.occasion === wanted)
    ? (wanted ?? "none")
    : defaultOccasion(pills);
  const shown = itemsOf(data.items, chosen);
  const anyReserved = shown.some((item) => item.reserved);
  const subtitle = hasIdeas
    ? subtitleOf(chosen, data.child.birthDate, today)
    : emptySubtitle(data.child.birthDate, today);

  return (
    <>
      {bars}
      {/* On a computer the notice is above both columns, in the page (#1015) */}
      {wishlist.offline && !computer ? (
        <Alert
          variant="offline"
          lead={it.offlineLead}
          className="lista-desideri__avviso"
        >
          {it.offlineText}
        </Alert>
      ) : null}

      {computer ? null : (
        <div className="testa-persona testa-persona--media">
          <Avatar name={name} color={data.child.color} size="xl" nameShown />
          <div className="testa-persona__testi">
            <h1 className="testa-persona__nome" tabIndex={-1}>
              {t(it.title, { name })}
            </h1>
            <p className="testa-persona__sotto">{subtitle}</p>
          </div>
        </div>
      )}

      {hasIdeas ? (
        <div className="lista-desideri__pillole">
          <ChipGroup scroll aria-label={it.occasionGroup}>
            {pills.map((pill) => (
              <Chip
                key={pill.occasion}
                pressed={pill.occasion === chosen}
                onClick={() => writeOccasion(pill.occasion)}
              >
                {pill.label}
              </Chip>
            ))}
          </ChipGroup>
        </div>
      ) : null}

      <div className="titolo-gruppo lista-desideri__idee">
        <h2 className="titolo-gruppo__titolo" tabIndex={-1} ref={ideasRef}>
          {it.ideasTitle}
          {hasIdeas ? (
            <>
              {" "}
              <span className="titolo-gruppo__conto">{shown.length}</span>
            </>
          ) : null}
        </h2>
        <IconButton
          icon="plus"
          className={computer ? "btn-icona--filo" : "btn-icona--pieno"}
          aria-label={t(it.add, { name })}
          aria-haspopup="dialog"
          onClick={openAdd}
          data-testid="idea-piu"
        />
      </div>

      {hasIdeas ? (
        shown.length > 0 ? (
          <List flush className="lista-desideri__righe">
            {shown.map((item) => {
              const line = ideaLine(item, data);
              return (
                <ListRow
                  key={item.id}
                  href={`/figli/${childId}/lista-desideri/${item.id}`}
                  icon={ideaIcon(item.title)}
                  title={item.title}
                  text={line || undefined}
                  textId={line ? `idea-info-${item.id}` : undefined}
                  nameFromTitle
                  // With the panel open, another idea takes the place of the
                  // open one: no history entry more, so Esc («back») leaves
                  // the panel and not the idea before.
                  replace={computer && ideaId !== null}
                  titleSuffix={
                    item.reserved ? it.reservedNameSuffix : undefined
                  }
                  tag={item.reserved ? it.reservedTag : undefined}
                  tagVariant="quieta"
                  arrow
                  current={item.id === ideaId && computer ? "true" : false}
                  data-testid={rowTestId(item.id)}
                />
              );
            })}
          </List>
        ) : (
          <p className="lista-desideri__vuota-pillola">{it.emptyPill}</p>
        )
      ) : (
        <>
          <div className="riquadro-nest riquadro-nest--icona lista-desideri__vuoto">
            <Icon name="gift" size="l" />
            <div className="lista-desideri__vuoto-testi">
              <h3 className="lista-desideri__vuoto-titolo">{it.emptyTitle}</h3>
              <p className="riquadro-nest__testo">
                {t(computer ? it.emptyTextComputer : it.emptyTextPhone, {
                  name,
                })}
              </p>
              {computer ? (
                <Button
                  variant="secondary"
                  aria-haspopup="dialog"
                  onClick={openAdd}
                >
                  {it.newIdea}
                </Button>
              ) : null}
            </div>
          </div>
          <p className="lista-desideri__nota">{it.emptyNote}</p>
        </>
      )}

      {anyReserved ? (
        <p className="lista-desideri__nota">
          {computer ? it.noteReservedComputer : it.noteReservedPhone}
        </p>
      ) : null}

      {sheet === "add" ? (
        <AddIdeaSheet
          childId={childId}
          childName={name}
          pills={pills}
          initialOccasion={chosen}
          onClose={() => setSheet(null)}
          onAdded={async (occasion) => {
            // The new row takes the focus once the sheet has left (spec §6).
            focusRequest?.set({
              kind: "new",
              known: new Set(data.items.map((item) => item.id)),
            });
            await wishlist.reload();
            writeOccasion(occasion);
            onChanged?.();
            showToast({ text: it.added, icon: null });
          }}
        />
      ) : null}
      {sheet === "share" ? (
        <ShareSheet
          childId={childId}
          childName={name}
          chosen={chosen}
          linkOccasion={data.linkOccasion}
          nextOccasion={newLinkOccasion(chosen, pills)}
          hasIdeas={hasIdeas}
          onLinkChange={(occasion) => {
            wishlist.setLinkOccasion(occasion);
            void wishlist.reload();
            onChanged?.();
          }}
          onClose={() => {
            // Once the sheet has left, the focus is back on «Condividi». It
            // goes to the ideas if that button is gone (no ideas, link off) or
            // never had the focus (a tap in Safari).
            focusRequest?.set({ kind: "ideas", onlyIfLost: canShare });
            setSheet(null);
          }}
        />
      ) : null}
    </>
  );
}
