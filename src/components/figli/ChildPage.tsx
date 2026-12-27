"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { BarAction } from "@/components/ui/AppFrame/BarAction";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { EmptyState } from "@/components/ui/EmptyState/EmptyState";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ValueRow } from "@/components/ui/List/List";
import { useIsDesktop } from "@/components/ui/overlay";
import { PageError } from "@/components/ui/PageError/PageError";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { brandText, messages } from "@/lib/brand";
import { openCalendarForChild } from "@/lib/calendar-child-filter";
import { t } from "@/lib/i18n";
import { ChildSheet, type SheetFocus } from "./ChildSheet";
import { ChildSkeleton } from "./ChildSkeleton";
import { it } from "./messages/it";
import {
  headSubtitle,
  isProfileEmpty,
  notesText,
  schoolRows,
  sizeRows,
  sizesUpdatedText,
  type ChildData,
  type Row,
} from "./model";
import {
  removeChild,
  saveChildProfile,
  type ChildProfileValues,
  type RemoveResult,
  type SaveResult,
} from "./save";
import { useChildProfile } from "./useChildProfile";

const notFoundTexts = messages.systemPages.notFound;

type OpenSheet = (focus: SheetFocus) => void;

/** `/nest`: where «Il tuo Nest» leads and where a removed child goes. */
const NEST_HREF = "/nest";

/**
 * Profilo di un figlio (A14, #547). The server has only checked that the
 * address is a child of the Nest; the data is read here, in the browser, so
 * the page has its own loading and error states and the HTML carries nothing
 * of the child but the name the bar needs.
 */
export function ChildPage({
  childId,
  childName,
}: {
  childId: string;
  /** For the name of the action of the bar while the page loads */
  childName: string;
}) {
  const router = useRouter();
  const profile = useChildProfile(childId);
  const { showToast } = useToast();
  const desktop = useIsDesktop();
  const [sheet, setSheet] = useState<{ focus: SheetFocus } | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const retriedPage = useRef(false);
  const wasOpen = useRef(false);

  const { status, data } = profile;
  const ready = status === "ready" && data !== null;
  const name = data?.child.name ?? childName;

  const focusHeading = useCallback((selector: string) => {
    mainRef.current?.querySelector<HTMLElement>(selector)?.focus();
  }, []);

  // After a «Riprova» of the page error that worked, the focus goes to the name.
  useEffect(() => {
    if (ready && retriedPage.current) {
      retriedPage.current = false;
      focusHeading("h1");
    }
  }, [ready, focusHeading]);

  // The sheet has left. The sheet gives the focus back to what opened it; if
  // that is gone (the button of the empty state) the focus goes to the first
  // section, or to the name when there is none.
  useEffect(() => {
    const isOpen = sheet !== null;
    if (wasOpen.current && !isOpen) {
      if (
        document.activeElement === null ||
        document.activeElement === document.body
      ) {
        focusHeading(mainRef.current?.querySelector("h2") ? "h2" : "h1");
      }
    }
    wasOpen.current = isOpen;
  }, [sheet, focusHeading]);

  const openSheet: OpenSheet = (focus) => setSheet({ focus });

  const handleSave = async (
    values: ChildProfileValues,
  ): Promise<SaveResult> => {
    const result = await saveChildProfile(childId, values);
    if (!result.ok) return result;
    // The page shows the new values at once; a failed reading leaves the
    // «offline» notice, the save itself worked.
    await profile.reload();
    showToast({ text: it.saved, withoutNav: true });
    return result;
  };

  const handleRemove = async (): Promise<RemoveResult> => {
    const result = await removeChild(childId);
    if (!result.ok) return result;
    // The toast lives in the layout: it stays after the page changes.
    showToast({ lead: name, text: brandText(it.removed), withoutNav: true });
    // `replace`: going back never returns to the page of someone who is gone.
    router.replace(NEST_HREF);
    return result;
  };

  // The page is the same as the 404 of the frame: `SystemPage` is the `main`.
  if (status === "missing") {
    return (
      <SystemPage
        brand={false}
        eyebrow={notFoundTexts.eyebrow}
        title={notFoundTexts.title}
        text={notFoundTexts.text}
        primary={{ label: notFoundTexts.action, href: "/oggi" }}
      />
    );
  }

  return (
    <main
      ref={mainRef}
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina-desktop"
    >
      {status === "loading" || ready ? (
        <BarAction
          icon="pencil"
          text={it.edit}
          label={t(it.editAria, { name })}
          aria-haspopup="dialog"
          inactive={!ready}
          onClick={() => openSheet("name")}
        />
      ) : null}

      {status === "loading" ? <ChildSkeleton /> : null}

      {status === "error" ? (
        <ErrorBlock desktop={desktop}>
          <PageError
            headingLevel={1}
            retrying={profile.retrying}
            onRetry={() => {
              retriedPage.current = true;
              void profile.retry();
            }}
            exit={{ label: it.backToToday, href: "/oggi" }}
          />
        </ErrorBlock>
      ) : null}

      {ready ? (
        <>
          <ProfileContent
            data={data}
            offline={profile.offline}
            desktop={desktop}
            onOpenCalendar={() => openCalendarForChild(router, childId)}
            openSheet={openSheet}
          />
          <ChildSheet
            open={sheet !== null}
            onClose={() => setSheet(null)}
            focusOn={sheet?.focus ?? "name"}
            data={data}
            onSave={handleSave}
            onRemove={handleRemove}
          />
        </>
      ) : null}
    </main>
  );
}

/** «← Il tuo Nest» above the head, on a computer only (the phone has the arrow of the bar). */
export function NestBackLink() {
  return (
    <Link href={NEST_HREF} className="figlio-indietro">
      <Icon name="arrow-left" />
      {brandText(it.backToNest)}
    </Link>
  );
}

/** The whole-page error: on a computer under «← Il tuo Nest», in the left column. */
function ErrorBlock({
  desktop,
  children,
}: {
  desktop: boolean;
  children: React.ReactNode;
}) {
  if (!desktop) return <>{children}</>;
  return (
    <div className="colonne-profilo figlio-colonne">
      <div className="colonne-profilo__colonna">
        <NestBackLink />
        {children}
      </div>
    </div>
  );
}

function ProfileContent({
  data,
  offline,
  desktop,
  onOpenCalendar,
  openSheet,
}: {
  data: ChildData;
  offline: boolean;
  desktop: boolean;
  onOpenCalendar: () => void;
  openSheet: OpenSheet;
}) {
  const { child, profile, teachers } = data;
  const subtitle = headSubtitle(child.birthDate, data.readAt);
  const school = schoolRows(profile, teachers);
  const sizes = sizeRows(profile);
  const notes = notesText(profile);
  const updated =
    sizes.length > 0 ? sizesUpdatedText(profile, data.readAt) : null;
  const empty = isProfileEmpty(profile, teachers);

  return (
    <>
      {offline ? <Alert variant="offline">{it.offlineText}</Alert> : null}
      <div className="colonne-profilo figlio-colonne">
        <div className="colonne-profilo__colonna">
          {desktop ? <NestBackLink /> : null}
          <div className="testa-persona">
            <Avatar name={child.name} color={child.color} size="xl" nameShown />
            <div className="testa-persona__testi">
              <h1 className="testa-persona__nome" tabIndex={-1}>
                {child.name}
              </h1>
              {subtitle ? (
                <p className="testa-persona__sotto">{subtitle}</p>
              ) : null}
            </div>
          </div>

          <div className="figlio-pulsanti">
            <Button
              variant="tenue"
              href="/calendario"
              onClick={(event) => {
                event.preventDefault();
                onOpenCalendar();
              }}
            >
              {it.chips.events}
            </Button>
            <Button variant="tenue" href={`/figli/${child.id}/lista-desideri`}>
              {it.chips.wishes}
            </Button>
          </div>

          {school.length > 0 ? (
            <Section title={it.sections.school}>
              <Rows rows={school} />
            </Section>
          ) : null}

          {empty ? (
            <div className="figlio-vuoto">
              <EmptyState
                large
                title={t(it.empty.title, { name: child.name })}
                text={it.empty.text}
                actions={
                  <>
                    <Button
                      full
                      icon="plus"
                      aria-haspopup="dialog"
                      onClick={() => openSheet("school")}
                    >
                      {it.empty.addSchool}
                    </Button>
                    <Button
                      full
                      variant="secondary"
                      icon="plus"
                      aria-haspopup="dialog"
                      onClick={() => openSheet("sizes")}
                    >
                      {it.empty.addSizes}
                    </Button>
                  </>
                }
              />
            </div>
          ) : null}
        </div>

        <div className="colonne-profilo__colonna">
          {sizes.length > 0 ? (
            <Section title={it.sections.sizes}>
              <Rows rows={sizes} />
              {updated ? <p className="figlio-aggiornate">{updated}</p> : null}
            </Section>
          ) : null}
          {notes ? (
            <Section title={it.sections.notes}>
              <p className="figlio-note">{notes}</p>
            </Section>
          ) : null}
        </div>
      </div>
    </>
  );
}

/** A section with its `h2` (it can take the focus after a save). */
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const titleId = useId();
  return (
    <section className="figlio-sezione" aria-labelledby={titleId}>
      <h2 className="figlio-sezione__titolo" id={titleId} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Rows with the label above and the value below, no action. */
function Rows({ rows }: { rows: ReadonlyArray<Row> }) {
  return (
    <List flush>
      {rows.map((row) => (
        <ValueRow key={row.label} label={row.label} value={row.value} />
      ))}
    </List>
  );
}
