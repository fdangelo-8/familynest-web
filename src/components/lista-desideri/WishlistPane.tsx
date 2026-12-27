"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/Alert/Alert";
import { BarAction } from "@/components/ui/AppFrame/BarAction";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { Chip, ChipGroup } from "@/components/ui/Chip/Chip";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { List, ListRow } from "@/components/ui/List/List";
import { PageError } from "@/components/ui/PageError/PageError";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { buildWishlistLink } from "@/lib/origin";
import { toDayKey } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { AddIdeaSheet } from "./AddIdeaSheet";
import { CopyLinkSheet } from "./CopyLinkSheet";
import { ShareBlock } from "./ShareBlock";
import { disableWishlistLink, shareWishlist } from "./api";
import { it } from "./messages/it";
import {
  MAX_IDEAS,
  buildPills,
  defaultOccasion,
  emptySubtitle,
  ideaIcon,
  ideaLine,
  itemsOf,
  shareView,
  occasionOfSlug,
  occasionSlug,
  subtitleOf,
  type Occasion,
} from "./model";
import type { Wishlist } from "./useWishlist";
import { WishlistSkeleton } from "./WishlistSkeleton";

/** Puts the address in the clipboard; false if the browser does not allow it. */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

type Sheet = { type: "add" } | { type: "copy"; url: string };

/**
 * Where the focus goes once the list is on screen again: «Idee regalo» (after
 * an idea was eliminated or received), the row of an idea (the panel closed)
 * or the row that is new (an idea was added; `known` are the ids from before).
 */
export type FocusRequest =
  | { kind: "ideas" }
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
  const [disabling, setDisabling] = useState(false);
  const [sharing, setSharing] = useState(false);
  const sharingRef = useRef(false);
  const ideasRef = useRef<HTMLHeadingElement>(null);
  const disableRef = useRef<HTMLButtonElement>(null);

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
    requestAnimationFrame(() => target.focus());
  });

  const today = data ? toDayKey(data.readAt) : "";
  const pills = data ? buildPills(data.child.birthDate, today) : [];
  const hasIdeas = data ? data.items.length > 0 : false;
  const share = data ? shareView(data) : null;
  const canShare =
    data !== null &&
    share !== null &&
    (hasIdeas || share.kind === "active") &&
    share.kind !== "no-birth";

  const openAdd = () => {
    if (data && data.items.length >= MAX_IDEAS) {
      showToast({ text: it.limit, icon: null });
      return;
    }
    setSheet({ type: "add" });
  };

  const handleShare = async () => {
    if (sharingRef.current) return;
    sharingRef.current = true;
    setSharing(true);
    const result = await shareWishlist(childId);
    if (!result.ok) {
      showToast({ text: it.shareFailed, icon: null });
    } else {
      const url = buildWishlistLink(window.location.origin, result.code);
      const copied = await copyToClipboard(url);
      if (copied) {
        showToast({ text: it.shareCopied });
      } else {
        setSheet({ type: "copy", url });
      }
      await wishlist.reload();
      onChanged?.();
    }
    sharingRef.current = false;
    setSharing(false);
  };

  const handleDisable = async (): Promise<boolean> => {
    const result = await disableWishlistLink(childId);
    if (!result.ok) return false;
    await wishlist.reload();
    onChanged?.();
    showToast({ text: it.disabledToast });
    return true;
  };

  const handleRetry = async () => {
    const [ok] = await Promise.all([wishlist.retry(), alsoRetry?.()]);
    // The error is gone: the focus goes to the ideas.
    if (ok) requestAnimationFrame(() => ideasRef.current?.focus());
  };

  const bars = (
    <>
      {canShare && data ? (
        <BarAction
          icon="share"
          text={computer ? it.shareComputer : it.share}
          label={it.shareComputer}
          aria-haspopup="dialog"
          inactive={sharing}
          onClick={() => void handleShare()}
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

  if (!ready || !data || !share) {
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

      {hasIdeas || share.kind === "active" ? (
        <div className="lista-desideri__condivisione">
          <ShareBlock
            view={share}
            onDisable={() => setDisabling(true)}
            disableRef={disableRef}
          />
        </div>
      ) : null}

      {sheet?.type === "add" ? (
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
      {sheet?.type === "copy" ? (
        <CopyLinkSheet url={sheet.url} onClose={() => setSheet(null)} />
      ) : null}
      <ConfirmDialog
        open={disabling}
        onClose={() => {
          setDisabling(false);
          // «Disattiva il link» is gone: the focus goes to the ideas.
          requestAnimationFrame(() => {
            if (
              document.activeElement === null ||
              document.activeElement === document.body
            ) {
              ideasRef.current?.focus();
            }
          });
        }}
        title={it.disableTitle}
        text={it.disableText}
        errorText={it.disableError}
        actions={[
          {
            label: it.disableAction,
            variant: "pericolo-pieno",
            onClick: handleDisable,
          },
        ]}
      />
    </>
  );
}
