"use client";

import { ErrorPage } from "@/components/ui/SystemPage/ErrorPage";

/** A page with no account failed: the whole-page system error (A23 #556). */
export default function PublicError({ retry }: { retry: () => void }) {
  return <ErrorPage retry={retry} />;
}
