"use client";

import { useEffect, useRef } from "react";
import {
  useRouter,
  useSearchParams,
  useSelectedLayoutSegment,
} from "next/navigation";
import { ChildrenColumn } from "@/components/liste-desideri/ChildrenColumn";
import { it as listsIt } from "@/components/liste-desideri/messages/it";
import { useChildren } from "@/components/liste-desideri/useChildren";
import { ChildrenSkeleton } from "@/components/liste-desideri/WishlistsLoading";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { useShellLayout } from "@/lib/breakpoints";
import { messages } from "@/lib/brand";
import { IdeaPage, type LeaveIdea } from "./IdeaPage";
import { it } from "./messages/it";
import { occasionOfSlug, occasionSlug } from "./model";
import { useWishlist } from "./useWishlist";
import { WishlistPane, useFocusRequests } from "./WishlistPane";

const notFoundTexts = messages.systemPages.notFound;

/**
 * Lista desideri di un figlio (#32, A15 #548). The server has only checked
 * that the address is a child of the Nest; the list is read here, in the
 * browser, so the page has its own loading and error states and the HTML
 * carries nothing of the child or of the ideas. From 900 px the children are
 * on the left and this list on the right (the same page as `/liste-desideri`
 * with this child chosen). An idea (`/figli/<id>/lista-desideri/<idea>`) opens
 * in a panel next to the list on a computer and in place of the list on the
 * phone; this component lives in the layout, so the list is read once.
 */
export function WishlistPage({ childId }: { childId: string }) {
  const computer = useShellLayout() !== "telefono";
  const segment = useSelectedLayoutSegment();
  const ideaId = segment ? segment.toLowerCase() : null;
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const wishlist = useWishlist(childId);
  const children = useChildren(computer);
  const focusRequest = useFocusRequests();

  const listHref = (slug: string | null) =>
    `/figli/${childId}/lista-desideri${slug ? `?occasione=${slug}` : ""}`;

  // Idea done (eliminated, received, gone): the list, with the pill of the idea.
  const leave: LeaveIdea = ({ occasion, toast }) => {
    focusRequest.set({ kind: "ideas" });
    router.replace(listHref(occasionSlug(occasion)));
    showToast({ text: toast, icon: null });
  };

  // An idea opened from this list is a step in the history (the row is a
  // link): closing the panel takes that step back, so «Indietro» of the
  // browser does not need one press more for every idea opened. An idea
  // opened straight from its address has no step to take back.
  const openedFromList = useRef(false);
  const lastIdea = useRef<string | null>(ideaId);
  useEffect(() => {
    if (ideaId && lastIdea.current === null) openedFromList.current = true;
    if (!ideaId) openedFromList.current = false;
    lastIdea.current = ideaId;
  }, [ideaId]);

  // The panel is closed (X, Esc): the address goes back to the list.
  const closePanel = () => {
    if (ideaId) focusRequest.set({ kind: "row", id: ideaId });
    if (openedFromList.current) {
      router.back();
      return;
    }
    const slug =
      searchParams.get("occasione") ??
      occasionSlug(
        wishlist.data?.items.find((item) => item.id === ideaId)?.occasion ??
          "none",
      );
    router.replace(listHref(occasionOfSlug(slug) !== null ? slug : null), {
      scroll: false,
    });
  };

  // The page is the same as the 404 of the frame: `SystemPage` is the `main`.
  if (wishlist.status === "missing") {
    return (
      <SystemPage
        brand={false}
        eyebrow={notFoundTexts.eyebrow}
        title={notFoundTexts.title}
        text={notFoundTexts.text}
        primary={{ label: notFoundTexts.action, href: "/oggi" }}
      />
    );
  }

  // Phone: the idea takes the place of the list.
  if (!computer && ideaId) {
    return (
      <IdeaPage
        wishlist={wishlist}
        childId={childId}
        ideaId={ideaId}
        computer={false}
        onClose={closePanel}
        onLeave={leave}
        onChanged={() => void children.reload()}
      />
    );
  }

  const pane = (
    <WishlistPane
      wishlist={wishlist}
      childId={childId}
      computer={computer}
      ideaId={ideaId}
      focusRequest={focusRequest}
      onChanged={() => void children.reload()}
    />
  );

  if (!computer) {
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina pagina--liste-desideri"
      >
        <div className="lista-desideri">{pane}</div>
      </main>
    );
  }

  // The list itself did not load: one centred error, no columns (spec §5,
  // mockup 10), and one «Riprova» that reads both again. The alert of the
  // left column below is only for a failed read of the children while the
  // list did load.
  if (wishlist.status === "error" && !ideaId) {
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina pagina-desktop pagina-desktop--centrata"
      >
        <div className="lista-desideri lista-desideri--sola">
          <WishlistPane
            wishlist={wishlist}
            childId={childId}
            computer
            alone
            alsoRetry={children.retry}
            focusRequest={focusRequest}
          />
        </div>
      </main>
    );
  }

  const left =
    children.read && children.read.ok ? (
      <ChildrenColumn
        people={children.read.children}
        today={children.today}
        computer
        selectedId={childId}
        currentKind="page"
      />
    ) : children.read === null ? (
      <ChildrenSkeleton />
    ) : (
      <Alert
        variant="errore"
        action={
          <Button
            variant="link"
            loading={children.retrying}
            onClick={() => void children.retry()}
          >
            {it.retry}
          </Button>
        }
      >
        {it.childrenFailed}
      </Alert>
    );

  const data = wishlist.data;
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--liste-desideri"
    >
      <h1 className="visivamente-nascosto">{listsIt.title}</h1>
      {/* One notice above both columns (#1015) */}
      {wishlist.offline ? (
        <Alert
          variant="offline"
          lead={it.offlineLead}
          className="lista-desideri__avviso"
        >
          {it.offlineText}
        </Alert>
      ) : null}
      <div
        className={
          ideaId
            ? "colonne-desideri colonne-desideri--pannello"
            : "colonne-desideri"
        }
      >
        <div className="colonne-desideri__sinistra">{left}</div>
        <div className="colonne-desideri__destra lista-desideri">
          {ideaId && data ? (
            <div className="lista-desideri__testa-piccola">
              <Avatar
                name={data.child.name}
                color={data.child.color}
                size="riga"
                nameShown
              />
              <p className="lista-desideri__testa-nome">{data.child.name}</p>
            </div>
          ) : null}
          {pane}
        </div>
      </div>
      {ideaId ? (
        <IdeaPage
          wishlist={wishlist}
          childId={childId}
          ideaId={ideaId}
          computer
          onClose={closePanel}
          onLeave={leave}
          onChanged={() => void children.reload()}
        />
      ) : null}
    </main>
  );
}
