import type { Metadata } from "next";
import { pageTitle } from "@/lib/brand";

export const metadata: Metadata = {
  // Neither the name of the child nor the idea are in the title.
  title: pageTitle("Idea regalo"),
};

/** The idea is drawn by the layout, next to the list (panel) or in its place. */
export default function Page() {
  return null;
}
