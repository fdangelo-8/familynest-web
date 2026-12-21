"use client";

import { RootDocument } from "@/components/ui/RootDocument/RootDocument";
import { ErrorPage } from "@/components/ui/SystemPage/ErrorPage";

/**
 * A root layout broke. It replaces `<html>` and `<body>`, so it builds the
 * same document as the other pages (`RootDocument`: `globals.css`, Figtree,
 * `data-aspetto`, icon sprite, `lang="it"`). The cookie with the look cannot
 * be read here: the look of the system (light or dark as the device says).
 */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <RootDocument appearance="sistema">
      <ErrorPage retry={retry} />
    </RootDocument>
  );
}
