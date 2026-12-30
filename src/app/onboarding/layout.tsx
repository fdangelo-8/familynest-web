import { ClearRecentSearches } from "@/components/accesso/ClearRecentSearches";
import { rootMetadata } from "@/components/ui/RootDocument/RootDocument";
import { ArrivalToast } from "@/components/ui/RootDocument/ArrivalToast";
import { AccountDocument } from "@/components/ui/RootDocument/AccountDocument";
import { signedInViewport } from "@/components/ui/RootDocument/signed-in-viewport";
import { installMetadata } from "@/lib/pwa";

// Root layout of the onboarding: signed in, so the look comes from the cookie
// (#672). Blocking is allowed here only (see `AccountDocument`).
export const instant = false;
export const metadata = { ...rootMetadata, ...installMetadata };

export async function generateViewport() {
  return signedInViewport();
}

export default function OnboardingRootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <AccountDocument>
      <ArrivalToast withoutNav />
      {/* No Nest, or removed from it: nothing of a Nest stays here (#691) */}
      <ClearRecentSearches />
      {children}
    </AccountDocument>
  );
}
