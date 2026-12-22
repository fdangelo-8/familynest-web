"use client";

import { useRef, useSyncExternalStore } from "react";
import { ChildWishlist } from "@/components/lista-desideri/ChildWishlist";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { PageError } from "@/components/ui/PageError/PageError";
import { useShellLayout } from "@/lib/breakpoints";
import { brandText } from "@/lib/brand";
import { ChildrenColumn } from "./ChildrenColumn";
import { it } from "./messages/it";
import { useChildren } from "./useChildren";
import { WishlistsLoading } from "./WishlistsLoading";

function subscribeOnline(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

/**
 * `/liste-desideri`: a row per child (to the list of the child) and «Le
 * prossime occasioni» (Christmas and the next birthdays, standing still).
 * From 900 px it is two columns: the children on the left and, on the right,
 * the list of the first child (A15 part 2). Everything is read in the browser.
 */
export function WishlistsPage() {
  const computer = useShellLayout() !== "telefono";
  const headingRef = useRef<HTMLHeadingElement>(null);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const { read, today, retrying, retry, reload } = useChildren();

  async function retryRead() {
    if (retrying) return;
    const result = await retry();
    // The button is gone when the read worked: the focus goes to the page.
    if (result.ok) headingRef.current?.focus();
  }

  if (read === null) return <WishlistsLoading computer={computer} />;

  if (!read.ok) {
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina pagina-desktop pagina-desktop--centrata"
      >
        <PageError
          headingLevel={1}
          title={it.errorTitle}
          text={it.errorText}
          retrying={retrying}
          onRetry={() => void retryRead()}
        />
      </main>
    );
  }

  const children = read.children;
  const first = children[0];
  const offlineAlert = online ? null : (
    <Alert
      variant="offline"
      lead={it.offlineLead}
      className="liste-desideri__avviso"
    >
      {it.offlineText}
    </Alert>
  );
  const title = (
    <h1
      ref={headingRef}
      tabIndex={-1}
      className={
        computer
          ? "t-titolo-pagina liste-desideri__titolo visivamente-nascosto"
          : "t-titolo-pagina liste-desideri__titolo"
      }
    >
      {it.title}
    </h1>
  );
  const noChildren = (
    <div className="riquadro-nest liste-desideri__vuoto">
      <h2 className="riquadro-nest__titolo">{brandText(it.noChildrenTitle)}</h2>
      <p className="riquadro-nest__testo">{brandText(it.noChildrenText)}</p>
      <Button variant="secondary" href="/nest">
        {brandText(it.noChildrenAction)}
      </Button>
    </div>
  );

  // Computer: the children on the left, the list of the first child on the right.
  if (computer && first) {
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina pagina--liste-desideri"
      >
        {/* The offline notice is the one of the list on the right (one alert). */}
        {title}
        <div className="colonne-desideri">
          <div className="colonne-desideri__sinistra">
            <ChildrenColumn
              people={children}
              today={today}
              computer
              selectedId={first.id}
            />
          </div>
          <div className="colonne-desideri__destra lista-desideri">
            <ChildWishlist
              key={first.id}
              childId={first.id}
              computer
              onChanged={() => void reload()}
            />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--liste-desideri"
    >
      <div className="liste-desideri">
        {offlineAlert}
        {title}
        <p className="liste-desideri__frase">{it.intro}</p>
        {children.length === 0 ? (
          noChildren
        ) : (
          <ChildrenColumn people={children} today={today} computer={computer} />
        )}
      </div>
    </main>
  );
}
