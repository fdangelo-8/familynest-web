import { installMetadata, themeViewport } from "@/lib/pwa";

// The invitation can be opened in the installed app (#148).
export const metadata = installMetadata;
export const viewport = themeViewport();

export default function InvitoLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
