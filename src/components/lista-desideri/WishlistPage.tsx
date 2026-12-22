"use client";

import { ChildrenColumn } from "@/components/liste-desideri/ChildrenColumn";
import { it as listsIt } from "@/components/liste-desideri/messages/it";
import { useChildren } from "@/components/liste-desideri/useChildren";
import { ChildrenSkeleton } from "@/components/liste-desideri/WishlistsLoading";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { useShellLayout } from "@/lib/breakpoints";
import { messages } from "@/lib/brand";
import { it } from "./messages/it";
import { useWishlist } from "./useWishlist";
import { WishlistPane } from "./WishlistPane";

const notFoundTexts = messages.systemPages.notFound;

/**
 * Lista desideri di un figlio (#32, A15 #548 part 2). The server has only
 * checked that the address is a child of the Nest; the list is read here, in
 * the browser, so the page has its own loading and error states and the HTML
 * carries nothing of the child or of the ideas. From 900 px the children are
 * on the left and this list on the right (the same page as `/liste-desideri`
 * with this child chosen).
 */
export function WishlistPage({ childId }: { childId: string }) {
  const computer = useShellLayout() !== "telefono";
  const wishlist = useWishlist(childId);
  const children = useChildren(computer);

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

  const pane = (
    <WishlistPane
      wishlist={wishlist}
      childId={childId}
      computer={computer}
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
  if (wishlist.status === "error") {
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

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--liste-desideri"
    >
      <h1 className="visivamente-nascosto">{listsIt.title}</h1>
      <div className="colonne-desideri">
        <div className="colonne-desideri__sinistra">{left}</div>
        <div className="colonne-desideri__destra lista-desideri">{pane}</div>
      </div>
    </main>
  );
}
