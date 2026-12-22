"use client";

import { useRef, useState } from "react";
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
 * The list of one child (A15 #548, part 2): head, pills of the occasions,
 * «Idee regalo» and the ideas; on the phone it is the page, on a computer the
 * right column. It owns the actions of the page in the bars («Condividi»,
 * «Nuova idea») and the sheets. The list is read by the page, in the browser.
 */
export function WishlistPane({
  wishlist,
  childId,
  computer,
  onChanged,
}: {
  wishlist: Wishlist;
  childId: string;
  computer: boolean;
  /** An idea was added or the link changed: the page may read other counts again */
  onChanged?: () => void;
}) {
  const { status, data } = wishlist;
  const ready = status === "ready" && data !== null;
  const { showToast } = useToast();
  const [selected, setSelected] = useState<Occasion | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [disabling, setDisabling] = useState(false);
  const [sharing, setSharing] = useState(false);
  const sharingRef = useRef(false);
  const ideasRef = useRef<HTMLHeadingElement>(null);
  const disableRef = useRef<HTMLButtonElement>(null);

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
      showToast({
        text: "Non siamo riusciti a creare il link. Controlla la connessione e riprova.",
        icon: null,
      });
    } else {
      const url = buildWishlistLink(window.location.origin, result.code);
      const copied = await copyToClipboard(url);
      if (copied) {
        showToast({ text: "Link copiato. Mandalo a nonni e parenti." });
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
    showToast({
      text: "Link disattivato. Chi lo apre vede che la lista non è più attiva.",
    });
    return true;
  };

  const handleRetry = async () => {
    const ok = await wishlist.retry();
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
      {computer && (status === "loading" || ready) ? (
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
      <PageError
        headingLevel={computer ? 2 : 1}
        title={it.errorTitle}
        text={it.errorText}
        retrying={wishlist.retrying}
        onRetry={() => void handleRetry()}
      />
    );
  }

  const name = data.child.name;
  const chosen: Occasion = pills.some((pill) => pill.occasion === selected)
    ? (selected ?? "none")
    : defaultOccasion(pills);
  const shown = itemsOf(data.items, chosen);
  const anyReserved = shown.some((item) => item.reserved);
  const subtitle = hasIdeas
    ? subtitleOf(chosen, data.child.birthDate, today)
    : emptySubtitle(data.child.birthDate, today);

  return (
    <>
      {bars}
      {wishlist.offline ? (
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
                onClick={() => setSelected(pill.occasion)}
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
          className="btn-icona--pieno"
          aria-label={t(it.add, { name })}
          aria-haspopup="dialog"
          onClick={openAdd}
          data-testid="idea-piu"
        />
      </div>

      {hasIdeas ? (
        shown.length > 0 ? (
          <List flush className="lista-desideri__righe">
            {shown.map((item) => (
              <ListRow
                key={item.id}
                icon={ideaIcon(item.title)}
                title={item.title}
                text={ideaLine(item, data) || undefined}
                tag={item.reserved ? it.reservedTag : undefined}
                tagVariant="quieta"
              />
            ))}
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
          initialOccasion={defaultOccasion(pills)}
          onClose={() => setSheet(null)}
          onAdded={async (occasion) => {
            await wishlist.reload();
            setSelected(occasion);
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
        title="Disattivare il link?"
        text="Chi ha il link non vedrà più la lista. I regali già presi restano segnati."
        errorText="Non siamo riusciti a disattivare il link. Controlla la connessione e riprova."
        actions={[
          {
            label: "Disattiva",
            variant: "pericolo-pieno",
            onClick: handleDisable,
          },
        ]}
      />
    </>
  );
}
