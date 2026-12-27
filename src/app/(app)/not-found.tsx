import type { Metadata } from "next";
import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { messages, pageTitle } from "@/lib/brand";

const texts = messages.systemPages.notFound;

export const metadata: Metadata = { title: pageTitle(texts.browserTitle) };

/**
 * 404 inside the frame of the app (bars visible, decision D-A23-2 of #556):
 * the group of the system pages without the mark, which the bars replace.
 */
export default function AppNotFound() {
  return (
    <SystemPage
      brand={false}
      eyebrow={texts.eyebrow}
      title={texts.title}
      text={texts.text}
      primary={{ label: texts.action, href: "/oggi" }}
    />
  );
}
