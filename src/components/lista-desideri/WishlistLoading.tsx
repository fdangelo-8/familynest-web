"use client";

import { ChildrenSkeleton } from "@/components/liste-desideri/WishlistsLoading";
import { it as listsIt } from "@/components/liste-desideri/messages/it";
import { useShellLayout } from "@/lib/breakpoints";
import { WishlistSkeleton } from "./WishlistSkeleton";

/**
 * Shown inside the frame while the page opens: the shape of the list, with
 * the children on the left from 900 px (table 09).
 */
export function WishlistLoading() {
  const computer = useShellLayout() !== "telefono";
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--liste-desideri"
    >
      {computer ? (
        <>
          <h1 className="visivamente-nascosto">{listsIt.title}</h1>
          <div className="colonne-desideri">
            <div className="colonne-desideri__sinistra">
              <ChildrenSkeleton />
            </div>
            <div className="colonne-desideri__destra lista-desideri">
              <WishlistSkeleton computer />
            </div>
          </div>
        </>
      ) : (
        <div className="lista-desideri">
          <WishlistSkeleton />
        </div>
      )}
    </main>
  );
}
