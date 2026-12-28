"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { BarAction } from "@/components/ui/AppFrame/BarAction";
import { Button } from "@/components/ui/Button/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ValueRow } from "@/components/ui/List/List";
import { PageError } from "@/components/ui/PageError/PageError";
import { Panel } from "@/components/ui/Panel/Panel";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { t } from "@/lib/i18n";
import { deleteWishlistIdea } from "./api";
import { EditIdeaSheet } from "./EditIdeaSheet";
import { it } from "./messages/it";
import {
  addedLine,
  buildPills,
  ideaForLine,
  priceText,
  reservedText,
  shopOf,
  type IdeaDetail,
  type Occasion,
} from "./model";
import { toDayKey } from "@/lib/datetime";
import { useIdea } from "./useIdea";
import type { Wishlist } from "./useWishlist";

/** Where the page goes when it is done: the list, with a notice. */
export type LeaveIdea = (options: {
  occasion: Occasion;
  toast: string;
}) => void;

type Dialog = "received" | "remove";
type Notice = "network" | "server";

/** The values of an idea, as rows (only the ones that have a value). */
function IdeaRows({
  idea,
  wishlist,
}: {
  idea: IdeaDetail;
  wishlist: Wishlist;
}) {
  const data = wishlist.data;
  const shop = shopOf(idea);
  const price = priceText(idea.priceCents);
  return (
    <List flush className="idea-desideri__righe">
      {idea.privateNote ? (
        <ValueRow
          label={it.rowPrivate}
          value={idea.privateNote}
          help={it.rowPrivateHelp}
        />
      ) : null}
      {idea.note ? <ValueRow label={it.rowNote} value={idea.note} /> : null}
      {price ? <ValueRow label={it.rowCost} value={price} /> : null}
      {shop ? (
        idea.url ? (
          <ValueRow
            label={it.rowWhere}
            value={shop}
            action="open"
            openHref={idea.url}
            openLabel={t(it.openShop, { shop })}
          />
        ) : (
          <ValueRow label={it.rowWhere} value={shop} action="open" />
        )
      ) : null}
      {data ? (
        <ValueRow
          label={it.rowAdded}
          value={addedLine(idea, data, data.readAt)}
        />
      ) : null}
    </List>
  );
}

/** The shape of the page of an idea while it loads (spec §5). */
function IdeaSkeleton({ computer }: { computer: boolean }) {
  return (
    <>
      {computer ? null : (
        <div className="idea-desideri__scheletro-testa" aria-hidden="true">
          <Skeleton shape="testo-corto" />
          <Skeleton shape="testo" />
        </div>
      )}
      <SkeletonGroup label={it.loading} className="idea-desideri__scheletro">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="idea-desideri__scheletro-riga" key={index}>
            <Skeleton shape="testo" />
            <Skeleton shape="testo-corto" />
          </div>
        ))}
      </SkeletonGroup>
    </>
  );
}

/**
 * One idea (A15 #548, part 3): on the phone the page, on a computer the panel
 * on the right of the list. It reads the idea (with the name of who gives, only
 * here), and owns «Modifica», «Segna come ricevuto» and «Elimina l'idea».
 */
export function IdeaPage({
  wishlist,
  childId,
  ideaId,
  computer,
  onClose,
  onLeave,
  onChanged,
}: {
  wishlist: Wishlist;
  childId: string;
  ideaId: string;
  computer: boolean;
  /** The panel is closed (X, Esc): back to the list */
  onClose: () => void;
  onLeave: LeaveIdea;
  /** The idea changed: the page may read other counts again */
  onChanged?: () => void;
}) {
  const reading = useIdea(childId, ideaId);
  const { showToast } = useToast();
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  const listData = wishlist.data;
  const listReady = wishlist.status === "ready" && listData !== null;
  const idea = reading.status === "ready" ? reading.idea : null;
  const ready = idea !== null && listReady;

  // The idea is not there (or not of this child): back to the list.
  const missing = reading.status === "missing";
  const leave = useRef(onLeave);
  useEffect(() => {
    leave.current = onLeave;
  });
  useEffect(() => {
    if (missing) {
      leave.current({
        occasion:
          listData?.items.find((item) => item.id === ideaId)?.occasion ??
          "none",
        toast: it.gone,
      });
    }
  }, [missing, listData, ideaId]);

  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const failed =
    reading.status === "error" || wishlist.status === "error" ? true : false;

  const openEdit = () => {
    if (ready) setEditing(true);
  };

  /** Eliminate and «Segna come ricevuto»: the same function of the database. */
  const finish = async (kind: Dialog): Promise<boolean> => {
    if (!idea) return true;
    const result = await deleteWishlistIdea(idea.id);
    if (result.ok || result.reason === "gone") {
      await wishlist.reload();
      onChanged?.();
      onLeave({
        occasion: idea.occasion,
        toast: result.ok
          ? t(kind === "received" ? it.receivedToast : it.removeToast, {
              title: idea.title,
            })
          : it.gone,
      });
      return true;
    }
    // The dialog closes and the idea stays: the notice is in the page.
    setNotice(result.reason);
    return true;
  };

  const pills = listData
    ? buildPills(listData.child.birthDate, toDayKey(listData.readAt))
    : [];

  const noticeText =
    notice === "network"
      ? it.saveNetwork
      : notice === "server"
        ? it.saveServer
        : null;

  const alerts = (
    <>
      {noticeText ? (
        <Alert
          variant="errore"
          alertRef={noticeRef}
          tabIndex={-1}
          className="lista-desideri__avviso"
        >
          {noticeText}
        </Alert>
      ) : null}
      {/* On a computer the one notice is above the two columns (#1015) */}
      {wishlist.offline && !computer ? (
        <Alert
          variant="offline"
          lead={it.offlineLead}
          className="lista-desideri__avviso"
        >
          {it.offlineText}
        </Alert>
      ) : null}
    </>
  );

  const sheets =
    idea && listData ? (
      <>
        {editing ? (
          <EditIdeaSheet
            idea={idea}
            childName={listData.child.name}
            pills={pills}
            onClose={() => setEditing(false)}
            onSaved={async () => {
              await Promise.all([reading.reload(), wishlist.reload()]);
              onChanged?.();
              showToast({ text: it.saved, icon: null });
            }}
            onGone={() => {
              void wishlist
                .reload()
                .then(() =>
                  onLeave({ occasion: idea.occasion, toast: it.gone }),
                );
            }}
          />
        ) : null}
        <ConfirmDialog
          open={dialog === "received"}
          onClose={() => setDialog(null)}
          title={t(it.receivedTitle, { title: idea.title })}
          text={it.receivedText}
          actions={[
            {
              label: it.received,
              variant: "primary",
              onClick: () => finish("received"),
            },
          ]}
        />
        <ConfirmDialog
          open={dialog === "remove"}
          onClose={() => setDialog(null)}
          title={t(it.removeTitle, { title: idea.title })}
          text={
            idea.reservation
              ? t(it.removeTextReserved, { giver: idea.reservation.giverName })
              : it.removeText
          }
          actions={[
            {
              label: it.removeShort,
              variant: "pericolo-pieno",
              onClick: () => finish("remove"),
            },
          ]}
        />
      </>
    ) : null;

  const reservedBox =
    idea && listData && idea.reservation ? (
      <div className="riquadro-nest riquadro-nest--icona idea-desideri__prenotata">
        <Icon name="gift" size="l" />
        <p className="riquadro-nest__testo">
          {reservedText(idea, listData.readAt)}
        </p>
      </div>
    ) : null;

  // ------------------------------------------------------------ computer: panel
  if (computer) {
    const body: ReactNode = failed ? (
      <div className="idea-pannello__errore">
        <p className="idea-pannello__sotto">{it.errorText}</p>
        <Button
          variant="secondary"
          loading={reading.retrying || wishlist.retrying}
          onClick={() => void Promise.all([reading.retry(), wishlist.retry()])}
        >
          {it.retry}
        </Button>
      </div>
    ) : ready ? (
      <>
        {alerts}
        <p className="pannello__sottotitolo">
          {ideaForLine(listData.child.name, idea.occasion)}
        </p>
        {reservedBox}
        <h3 className="titoletto-gruppo idea-pannello__titoletto">
          {it.ideaSection}
        </h3>
        <IdeaRows idea={idea} wishlist={wishlist} />
        <p className="idea-desideri__nota">{it.removeNote}</p>
        {sheets}
      </>
    ) : (
      <IdeaSkeleton computer />
    );
    return (
      <Panel
        open
        address
        onClose={onClose}
        title={ready ? idea.title : failed ? it.ideaErrorTitle : it.loading}
        footerStart={
          <Button
            variant="link"
            inactive={!ready}
            onClick={() => setDialog("remove")}
            aria-haspopup="dialog"
          >
            {it.removeShort}
          </Button>
        }
        footerEnd={
          <>
            <Button
              variant="secondary"
              small
              inactive={!ready}
              aria-haspopup="dialog"
              onClick={openEdit}
            >
              {it.edit}
            </Button>
            <Button
              className="idea-pannello__ricevuto"
              small
              inactive={!ready}
              aria-haspopup="dialog"
              onClick={() => setDialog("received")}
            >
              {it.received}
            </Button>
          </>
        }
        data-testid="idea-pannello"
      >
        {body}
      </Panel>
    );
  }

  // ---------------------------------------------------------------- phone: page
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--liste-desideri"
    >
      <BarAction
        icon="pencil"
        text={it.edit}
        label={it.edit}
        aria-haspopup="dialog"
        inactive={!ready}
        onClick={openEdit}
      />
      <div className="lista-desideri idea-desideri">
        {failed ? (
          <PageError
            headingLevel={1}
            title={it.ideaErrorTitle}
            text={it.errorText}
            retrying={reading.retrying || wishlist.retrying}
            onRetry={() =>
              void Promise.all([reading.retry(), wishlist.retry()])
            }
          />
        ) : ready ? (
          <>
            {alerts}
            <h1 className="t-titolo-pagina idea-desideri__titolo">
              {idea.title}
            </h1>
            <p className="idea-desideri__sotto">
              {ideaForLine(listData.child.name, idea.occasion)}
            </p>
            {reservedBox}
            <h2 className="liste-desideri__sezione idea-desideri__sezione">
              {it.ideaSection}
            </h2>
            <IdeaRows idea={idea} wishlist={wishlist} />
            <div className="idea-desideri__azioni">
              <Button
                variant="secondary"
                full
                aria-haspopup="dialog"
                onClick={() => setDialog("received")}
              >
                {it.received}
              </Button>
            </div>
            <div className="idea-desideri__elimina">
              <Button
                variant="pericolo"
                aria-haspopup="dialog"
                onClick={() => setDialog("remove")}
              >
                {it.remove}
              </Button>
            </div>
            <p className="idea-desideri__nota">{it.removeNote}</p>
            {sheets}
          </>
        ) : (
          <IdeaSkeleton computer={false} />
        )}
      </div>
    </main>
  );
}
