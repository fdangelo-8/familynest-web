import type { Metadata } from "next";
import { pageTitle } from "@/lib/brand";

export const metadata: Metadata = {
  // The name of the child is not in the title: the title ends up in the history.
  title: pageTitle("Lista desideri"),
};

/** The list is drawn by the layout (it stays while an idea is open). */
export default function Page() {
  return null;
}
