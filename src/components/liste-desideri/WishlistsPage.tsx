"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { List, ListRow } from "@/components/ui/List/List";
import { PageError } from "@/components/ui/PageError/PageError";
import { useShellLayout } from "@/lib/breakpoints";
import { brandText } from "@/lib/brand";
import { toDayKey } from "@/lib/datetime";
import { memberInitials } from "@/lib/member-initials";
import { it } from "./messages/it";
import {
  buildOccasions,
  childLine,
  type WishlistChild,
  type WishlistsRead,
} from "./model";
import { readWishlists } from "./read";
import { WishlistsLoading } from "./WishlistsLoading";

function subscribeOnline(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

/** Initials of the children, unique among them (order of the Nest). */
function initialsOf(children: readonly WishlistChild[]): Map<string, string> {
  return memberInitials(
    children.map((child, index) => ({
      id: child.id,
      householdId: "nest",
      name: child.name,
      createdAt: new Date(1_700_000_000_000 + index * 1000).toISOString(),
    })),
  );
}

/**
 * `/liste-desideri`: a row per child (to the list of the child) and «Le
 * prossime occasioni» (Christmas and the next birthdays, standing still).
 * Everything is read in the browser. From 900 px the right column with the
 * list of the first child comes with the list page (part 2 of A15).
 */
export function WishlistsPage() {
  const computer = useShellLayout() !== "telefono";
  const headingRef = useRef<HTMLHeadingElement>(null);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const [read, setRead] = useState<WishlistsRead | null>(null);
  const [today, setToday] = useState("");
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    const result = await readWishlists();
    setToday(toDayKey(new Date()));
    setRead(result);
    return result;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void readWishlists().then((result) => {
      if (cancelled) return;
      setToday(toDayKey(new Date()));
      setRead(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    const result = await load();
    setRetrying(false);
    // The button is gone when the read worked: the focus goes to the page.
    if (result.ok) headingRef.current?.focus();
  }

  if (read === null) return <WishlistsLoading computer={computer} />;

  if (!read.ok) {
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina pagina-desktop pagina-desktop--centrata"
      >
        <PageError
          headingLevel={1}
          title={it.errorTitle}
          text={it.errorText}
          retrying={retrying}
          onRetry={() => void retry()}
        />
      </main>
    );
  }

  const children = read.children;
  const initials = initialsOf(children);
  const occasions = children.length > 0 ? buildOccasions(children, today) : [];

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--liste-desideri"
    >
      <div className="liste-desideri">
        {online ? null : (
          <Alert
            variant="offline"
            lead={it.offlineLead}
            className="liste-desideri__avviso"
          >
            {it.offlineText}
          </Alert>
        )}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className={
            computer
              ? "t-titolo-pagina liste-desideri__titolo visivamente-nascosto"
              : "t-titolo-pagina liste-desideri__titolo"
          }
        >
          {it.title}
        </h1>
        <p className="liste-desideri__frase">{it.intro}</p>

        {children.length === 0 ? (
          <div className="riquadro-nest liste-desideri__vuoto">
            <h2 className="riquadro-nest__titolo">
              {brandText(it.noChildrenTitle)}
            </h2>
            <p className="riquadro-nest__testo">
              {brandText(it.noChildrenText)}
            </p>
            <Button variant="secondary" href="/nest">
              {brandText(it.noChildrenAction)}
            </Button>
          </div>
        ) : (
          <>
            <List flush className="liste-desideri__figli">
              {children.map((child) => (
                <ListRow
                  key={child.id}
                  href={`/figli/${child.id}/lista-desideri`}
                  avatar={{
                    name: child.name,
                    color: child.color,
                    initials: initials.get(child.id),
                  }}
                  title={child.name}
                  text={childLine(child, computer)}
                  arrow
                />
              ))}
            </List>
            <section className="liste-desideri__gruppo">
              <h2 className="liste-desideri__sezione">{it.occasions}</h2>
              <List flush>
                {occasions.map((occasion) => (
                  <ListRow
                    key={occasion.key}
                    date={{ weekday: occasion.weekday, day: occasion.day }}
                    title={occasion.title}
                    text={occasion.line}
                    trailing={
                      occasion.child ? (
                        <Avatar
                          name={occasion.child.name}
                          color={occasion.child.color}
                          size="pila"
                          nameShown
                        />
                      ) : undefined
                    }
                  />
                ))}
              </List>
              <p className="liste-desideri__nota">{it.occasionsNote}</p>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
