"use client";

import { useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { List, ListRow } from "@/components/ui/List/List";
import { useIsDesktop } from "@/components/ui/overlay";
import {
  Sheet,
  SheetFooter,
  SheetFooterGroups,
} from "@/components/ui/Sheet/Sheet";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { Toggle } from "@/components/ui/Toggle/Toggle";
import { t } from "@/lib/i18n";
import { buildWishlistLink } from "@/lib/origin";
import { openMail, shareOrCopy } from "@/lib/share";
import { disableWishlistLink, shareWishlist, type Failure } from "./api";
import { CopyLinkSheet } from "./CopyLinkSheet";
import { it } from "./messages/it";
import { linkOccasionName, type LinkOccasion, type Occasion } from "./model";

/** Puts the address in the clipboard; false if the browser does not allow it. */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The control that was touched and is writing. */
type Writing = "switch" | "copy" | "send";

/**
 * «Condividi la lista di {nome}» (A15 #548, part 4; `cb1-26`, board 03): what
 * whoever has the link sees, the switch «Link acceso», «Copia il link» and
 * «Manda il link». Opening it writes and reads nothing: the code of the link
 * arrives only when the switch, the copy or the sending ask for it.
 */
export function ShareSheet({
  childId,
  childName,
  chosen,
  linkOccasion,
  nextOccasion,
  hasIdeas,
  onLinkChange,
  onClose,
}: {
  childId: string;
  childName: string;
  /** The pill of the list: a new link is for it */
  chosen: Occasion;
  /** Occasion of the active link, or null when it is off */
  linkOccasion: LinkOccasion | null;
  /** The occasion a link would have if it were turned on now */
  nextOccasion: LinkOccasion;
  /** A list without ideas can only turn its link off */
  hasIdeas: boolean;
  /** The database answered: the occasion of the link now, null when off */
  onLinkChange: (occasion: LinkOccasion | null) => void;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const computer = useIsDesktop();
  const [writing, setWriting] = useState<Writing | null>(null);
  // What the switch shows while its own write is running.
  const [switching, setSwitching] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualUrl, setManualUrl] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const busy = useRef(false);

  const on = linkOccasion !== null;
  const checked = switching ?? on;
  const unavailable = !on && !hasIdeas;
  const occasion = linkOccasion ?? nextOccasion;

  /** One write at a time: a second tap is ignored. */
  async function run(control: Writing, task: () => Promise<void>) {
    if (busy.current || unavailable) return;
    busy.current = true;
    setWriting(control);
    setError(null);
    await task();
    busy.current = false;
    setWriting(null);
  }

  const failedOn = (reason: Failure) =>
    setError(reason === "network" ? it.onNetwork : it.onServer);

  /** The address of the active link, turning it on first when it is off. */
  async function address(): Promise<string | null> {
    const result = await shareWishlist(childId, chosen);
    if (!result.ok) {
      failedOn(result.reason);
      return null;
    }
    onLinkChange(result.occasion);
    return buildWishlistLink(window.location.origin, result.code);
  }

  const toggle = (next: boolean) =>
    run("switch", async () => {
      setSwitching(next);
      if (next) {
        const result = await shareWishlist(childId, chosen);
        if (result.ok) {
          onLinkChange(result.occasion);
          showToast({ text: it.turnedOn, icon: null });
        } else {
          failedOn(result.reason);
        }
      } else {
        const result = await disableWishlistLink(childId);
        if (result.ok) {
          onLinkChange(null);
          showToast({ text: it.turnedOff, icon: null });
        } else {
          setError(result.reason === "network" ? it.offNetwork : it.offServer);
        }
      }
      setSwitching(null);
    });

  const copy = () =>
    run("copy", async () => {
      const url = await address();
      if (url === null) return;
      if (await copyToClipboard(url)) {
        showToast({ text: it.linkCopied });
      } else {
        setManualUrl(url);
      }
    });

  const send = () =>
    run("send", async () => {
      const url = await address();
      if (url === null) return;
      if (computer) {
        openMail(t(it.mailSubject, { name: childName }), url);
        return;
      }
      const outcome = await shareOrCopy(url);
      if (outcome === "copied") showToast({ text: it.linkCopied });
      if (outcome === "failed") setManualUrl(url);
    });

  const inactive = unavailable || writing !== null;
  const copyProps = {
    loading: writing === "copy",
    inactive: inactive && writing !== "copy",
  };
  const sendProps = {
    loading: writing === "send",
    inactive: inactive && writing !== "send",
  };

  return (
    <>
      <Sheet
        open
        layout="finestra"
        title={t(it.sharingTitle, { name: childName })}
        onClose={onClose}
        closeRequested={leaving}
        locked={writing !== null}
        footer={
          computer ? (
            <SheetFooterGroups
              start={
                <Button
                  variant="link"
                  {...copyProps}
                  onClick={() => void copy()}
                >
                  {it.copyLink}
                </Button>
              }
            >
              <Button
                variant="secondary"
                inactive={writing !== null}
                onClick={() => setLeaving(true)}
              >
                {it.cancel}
              </Button>
              <Button {...sendProps} onClick={() => void send()}>
                {it.mailLink}
              </Button>
            </SheetFooterGroups>
          ) : (
            <SheetFooter
              cancelLabel={it.copyLink}
              cancelLoading={copyProps.loading}
              cancelInactive={copyProps.inactive}
              onCancel={() => void copy()}
              action={{
                label: it.sendLink,
                ...sendProps,
                onClick: () => void send(),
              }}
            />
          )
        }
        data-testid="lista-condividi"
      >
        <p className="condividi-lista__testo">{it.sharingIntro}</p>
        {error ? <Alert variant="errore">{error}</Alert> : null}
        <List flush className="condividi-lista__righe">
          <ListRow
            icon="eye"
            title={it.seenTitle}
            text={t(it.seenText, {
              name: childName,
              occasion: linkOccasionName(occasion),
            })}
          />
          <ListRow icon="eye-off" title={it.hiddenTitle} text={it.hiddenText} />
          <ListRow
            icon="link"
            title={it.linkTitle}
            text={checked ? it.linkOn : it.linkOff}
            saving={writing !== null}
            trailing={
              <Toggle
                aria-label={it.linkTitle}
                checked={checked}
                busy={writing === "switch"}
                inactive={inactive}
                onChange={(next) => void toggle(next)}
              />
            }
          />
        </List>
        <p className="condividi-lista__testo">{it.linkNote}</p>
      </Sheet>
      {manualUrl !== null ? (
        <CopyLinkSheet url={manualUrl} onClose={() => setManualUrl(null)} />
      ) : null}
    </>
  );
}
