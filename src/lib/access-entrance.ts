/**
 * The entrance of the sign-in page (#553, #1254): first time on this phone.
 *
 * It starts in the first frame of a page loaded from the server, before any
 * script of the app, so the page is never seen still and then hidden again.
 * The sign is `data-entrata` on `<html>`: the CSS plays the entrance while it
 * is there, and `"fermo"` pauses it while a finger is down.
 */

import { ACCESS_ENTRANCE_KEY } from "./access-entrance-key";

export const ACCESS_ENTRANCE_ATTRIBUTE = "data-entrata";

/**
 * Starts the entrance, when it is due, and ends it by itself: at the end of
 * the sheet, at a key, at a focus inside the sheet, or at a tap. During a tap
 * nothing moves (the control stays under the finger) and the entrance ends
 * with the click, or just after the finger is lifted.
 *
 * The media query below is the one of `isComputerShape()`
 * (`components/accesso/fields.ts`): change the two together.
 *
 * Self-contained on purpose (no import, no outer variable):
 * `accessEntranceBootstrapScript` writes its source in the first frame.
 */
export function runAccessEntrance(
  win: Window,
  key: string,
  attribute: string,
  notice: boolean,
): void {
  const html = win.document.documentElement;
  if (html.hasAttribute(attribute)) return;
  // The computer shape has no entrance, and writes nothing.
  if (win.matchMedia("(min-width: 900px) and (min-height: 600px)").matches)
    return;
  try {
    if (win.localStorage.getItem(key)) return;
    win.localStorage.setItem(key, "1");
  } catch {
    return;
  }
  // With a notice the page is still: it is read at once.
  if (notice) return;

  const events = [
    "pointerdown",
    "pointerup",
    "pointercancel",
    "click",
    "keydown",
    "focusin",
    "animationend",
  ];
  let pressing = false;
  let timer = 0;
  const end = () => {
    win.clearTimeout(timer);
    for (const name of events) win.removeEventListener(name, handle, true);
    html.removeAttribute(attribute);
  };
  const handle = (event: Event) => {
    // Ended from outside (the page went away): only the listeners are left.
    if (!html.hasAttribute(attribute)) return end();
    const target = event.target as Element;
    const inSheet = () =>
      typeof target.closest === "function" &&
      target.closest(".entrata__foglio") !== null;
    if (event.type === "pointerdown") {
      pressing = true;
      win.clearTimeout(timer);
      html.setAttribute(attribute, "fermo");
    } else if (event.type === "pointerup") {
      // The click follows at once; where it does not, this closes the tap.
      timer = win.setTimeout(end, 80);
    } else if (event.type === "focusin") {
      // Not the focus that Next gives to `main`, nor the one of a press.
      if (!pressing && inSheet()) end();
    } else if (event.type === "animationend") {
      if (target.classList.contains("entrata__foglio")) end();
    } else {
      end();
    }
  };
  html.setAttribute(attribute, "");
  for (const name of events) win.addEventListener(name, handle, true);
}

/**
 * Script of the first frame (`RootDocument`), after the one of the splash,
 * which reads the key before this one writes it. It acts only on `/accesso`;
 * the notices are the ones of the page (`?errore=…`, `?account=eliminato`).
 */
export function accessEntranceBootstrapScript(): string {
  const config = JSON.stringify({
    key: ACCESS_ENTRANCE_KEY,
    attribute: ACCESS_ENTRANCE_ATTRIBUTE,
  });
  return (
    "(function(c){" +
    `var run=${runAccessEntrance.toString()};` +
    "try{" +
    "if(location.pathname!=='/accesso')return;" +
    "var q=new URLSearchParams(location.search);" +
    "var e=q.get('errore');" +
    "run(window,c.key,c.attribute,e==='google'||e==='apple'||e==='accesso'||q.get('account')==='eliminato')" +
    "}catch(e){}" +
    `})(${config});`
  );
}

/** For a page reached without loading it (a change of page inside the app). */
export function startAccessEntrance(notice: boolean): void {
  runAccessEntrance(
    window,
    ACCESS_ENTRANCE_KEY,
    ACCESS_ENTRANCE_ATTRIBUTE,
    notice,
  );
}

export function endAccessEntrance(): void {
  document.documentElement.removeAttribute(ACCESS_ENTRANCE_ATTRIBUTE);
}

export function isAccessEntranceRunning(): boolean {
  return document.documentElement.hasAttribute(ACCESS_ENTRANCE_ATTRIBUTE);
}

export function subscribeAccessEntrance(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, {
    attributeFilter: [ACCESS_ENTRANCE_ATTRIBUTE],
  });
  return () => observer.disconnect();
}
