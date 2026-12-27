"use client";

import { useEffect, useRef } from "react";

import { useWishlist } from "./useWishlist";
import { WishlistPane, useFocusRequests } from "./WishlistPane";

/** Reads the list of a child and shows it (the right column of `/liste-desideri`). */
export function ChildWishlist({
  childId,
  computer,
  onChanged,
  onOffline,
}: {
  childId: string;
  computer: boolean;
  onChanged?: () => void;
  /** The list says it may be old (no network): the page shows one notice above both columns (#1015) */
  onOffline?: (offline: boolean) => void;
}) {
  const wishlist = useWishlist(childId);
  const focusRequest = useFocusRequests();
  const offline = wishlist.offline;
  const report = useRef(onOffline);
  useEffect(() => {
    report.current = onOffline;
  });
  useEffect(() => {
    report.current?.(offline);
    return () => report.current?.(false);
  }, [offline]);
  return (
    <WishlistPane
      wishlist={wishlist}
      childId={childId}
      computer={computer}
      focusRequest={focusRequest}
      onChanged={onChanged}
    />
  );
}
