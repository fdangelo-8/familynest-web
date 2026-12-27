"use client";

import { ErrorPage } from "@/components/ui/SystemPage/ErrorPage";

/** A page of the onboarding failed: the whole-page system error (A23 #556). */
export default function OnboardingError({ retry }: { retry: () => void }) {
  return <ErrorPage retry={retry} />;
}
