"use client";

import { useWishlist } from "./useWishlist";
import { WishlistPane } from "./WishlistPane";

/** Reads the list of a child and shows it (the right column of `/liste-desideri`). */
export function ChildWishlist({
  childId,
  computer,
  onChanged,
}: {
  childId: string;
  computer: boolean;
  onChanged?: () => void;
}) {
  const wishlist = useWishlist(childId);
  return (
    <WishlistPane
      wishlist={wishlist}
      childId={childId}
      computer={computer}
      onChanged={onChanged}
    />
  );
}
