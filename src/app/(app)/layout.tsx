import { Suspense } from "react";
import { CalendarFilterProvider } from "@/components/calendario-filtro/CalendarFilter";
import { DeviceDataWatch } from "@/components/offline/DeviceDataWatch";
import { AppearanceSync } from "@/components/ui/AppFrame/AppearanceSync";
import { BarActionProvider } from "@/components/ui/AppFrame/BarAction";
import { BottomNav } from "@/components/ui/AppFrame/BottomNav";
import { DesktopBar } from "@/components/ui/AppFrame/DesktopBar";
import { FrameError } from "@/components/ui/AppFrame/FrameError";
import { NestProvider } from "@/components/ui/AppFrame/NestProvider";
import { NewsStateProvider } from "@/components/ui/AppFrame/NewsState";
import { NotificationCountProvider } from "@/components/ui/AppFrame/NotificationCount";
import { PhoneHeader } from "@/components/ui/AppFrame/PhoneHeader";
import { Shell } from "@/components/ui/AppFrame/Shell";
import { ShortcutsProvider } from "@/components/ui/AppFrame/Shortcuts";
import { SideNav } from "@/components/ui/AppFrame/SideNav";
import { SkipLink } from "@/components/ui/AppFrame/SkipLink";
import { NewsSheet } from "@/components/ui/NewsSheet/NewsSheet";
import { ArrivalToast } from "@/components/ui/RootDocument/ArrivalToast";
import { AccountDocument } from "@/components/ui/RootDocument/AccountDocument";
import { rootMetadata } from "@/components/ui/RootDocument/RootDocument";
import { signedInViewport } from "@/components/ui/RootDocument/signed-in-viewport";
import { InstallVisit } from "@/components/install/InstallVisit";
import { requireNest } from "@/lib/nest-frame";
import { installMetadata } from "@/lib/pwa";

// The layout is NOT a guard for page content: every page that reads data
// calls `requireNest()` first (see src/lib/nest-frame.ts).
// The session is checked on the server on every request (no middleware).
// Reading the session is request-time data, so it sits inside <Suspense>.
async function AppFrame({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  // Redirects to /accesso or /onboarding when the user cannot see the frame.
  const frame = await requireNest();

  return (
    <NestProvider
      nestName={frame.nestName}
      members={frame.members}
      me={frame.me}
      startLens={frame.startLens}
      defaultVisibility={frame.defaultVisibility}
    >
      <NotificationCountProvider initialCount={frame.unreadNotifications}>
        <NewsStateProvider sheetEnabled={!frame.failed}>
          <BarActionProvider>
            <ShortcutsProvider>
              <AppearanceSync appearance={frame.appearance} />
              <SkipLink />
              {/* The people filter and the way of seeing the calendar (#537,
                §6) live here, above the template that starts a page over when
                it is shown again: they stay between Giorno, Settimana, Mese
                and the message, and are lost when the person leaves the
                calendar or loads the page again. */}
              <CalendarFilterProvider>
                <Shell sidebar={<SideNav />}>
                  <PhoneHeader />
                  <DesktopBar />
                  {frame.failed ? <FrameError /> : children}
                  <BottomNav />
                </Shell>
              </CalendarFilterProvider>
              {frame.failed ? null : modal}
              {frame.failed ? null : <NewsSheet />}
              {/* What the installed app keeps on the phone (#691) */}
              <DeviceDataWatch />
              {/* The visits that decide the invite to add the icon (#148) */}
              <InstallVisit />
            </ShortcutsProvider>
          </BarActionProvider>
        </NewsStateProvider>
      </NotificationCountProvider>
    </NestProvider>
  );
}

// Root layout of the pages with an account: the document reads the look from
// the cookie (#672), so blocking is allowed here only; the pages of the other
// group stay static.
export const instant = false;
export const metadata = { ...rootMetadata, ...installMetadata };

export async function generateViewport() {
  return signedInViewport();
}

export default function AppLayout({
  children,
  modal,
}: Readonly<{ children: React.ReactNode; modal: React.ReactNode }>) {
  return (
    <AccountDocument>
      <ArrivalToast />
      <Suspense fallback={null}>
        <AppFrame modal={modal}>{children}</AppFrame>
      </Suspense>
    </AccountDocument>
  );
}
