import {
  RootDocument,
  rootMetadata,
  rootViewport,
} from "@/components/ui/RootDocument/RootDocument";

// Root layout of the pages with no account (privacy, terms, sign-in, invite,
// wish list, gallery): the look is fixed to «sistema» (decision 3 of #623), so
// the pages stay static, with no cookie read (#672).
export const metadata = rootMetadata;
export const viewport = rootViewport;

export default function PublicRootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <RootDocument appearance="sistema">{children}</RootDocument>;
}
