"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  removeMember,
  setAdmin,
  type Failure,
} from "@/app/(app)/membri/[id]/actions";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar, type MemberColor } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { List, ValueRow } from "@/components/ui/List/List";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { brandText } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";

export type AdultViewProps = {
  id: string;
  name: string;
  color: MemberColor;
  initials: string;
  /** The adult organizes */
  isAdmin: boolean;
  /** The viewer organizes */
  viewerIsAdmin: boolean;
  /** Exactly two adults and nobody else: nobody can be taken out or changed */
  couple: boolean;
  /** «settembre 2026» */
  since: string | null;
  /** One text for each calendar switched on, already written */
  calendars: string[];
};

const failureIcon = (failure: Failure) =>
  failure === "network" ? ("wifi-off" as const) : ("circle-alert" as const);

/**
 * The page of an adult of the Nest (`cb1-20`): who they are, the role, the
 * calendars they share, since when. Who organizes (not in a couple) can
 * change the role and take the person out.
 */
export function AdultView({
  id,
  name,
  color,
  initials,
  isAdmin: initialAdmin,
  viewerIsAdmin,
  couple,
  since,
  calendars,
}: AdultViewProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const canChange = viewerIsAdmin && !couple;

  const [admin, setAdminState] = useState(initialAdmin);
  const [roleOpen, setRoleOpen] = useState(false);
  const [roleChoice, setRoleChoice] = useState<string>(
    initialAdmin ? "admin" : "member",
  );
  const [roleBusy, setRoleBusy] = useState(false);
  const [roleClosing, setRoleClosing] = useState(false);
  const [roleFailure, setRoleFailure] = useState<Failure | null>(null);
  const roleBusyRef = useRef(false);

  const [confirming, setConfirming] = useState(false);
  const [removalFailure, setRemovalFailure] = useState<Failure | null>(null);
  const failureRef = useRef<HTMLDivElement>(null);

  // The error of the removal takes the focus: it is read aloud.
  useEffect(() => {
    if (removalFailure) failureRef.current?.focus();
  }, [removalFailure]);

  const subtitle = admin
    ? viewerIsAdmin
      ? it.roleWithYou
      : it.roleOrganizes
    : it.roleParticipates;

  function openRole() {
    setRoleChoice(admin ? "admin" : "member");
    setRoleFailure(null);
    setRoleClosing(false);
    setRoleOpen(true);
  }

  async function saveRole() {
    if (roleBusyRef.current) return;
    const next = roleChoice === "admin";
    if (next === admin) {
      setRoleClosing(true);
      return;
    }
    roleBusyRef.current = true;
    setRoleBusy(true);
    setRoleFailure(null);
    let result: Awaited<ReturnType<typeof setAdmin>>;
    try {
      result = await setAdmin(id, next);
    } catch {
      result = { ok: false, reason: "network" };
    }
    roleBusyRef.current = false;
    setRoleBusy(false);
    if (!result.ok) {
      setRoleFailure(result.reason);
      return;
    }
    setAdminState(next);
    setRoleClosing(true);
    showToast({ text: it.roleChanged, icon: null, withoutNav: true });
    router.refresh();
  }

  async function remove(): Promise<void> {
    setRemovalFailure(null);
    let result: Awaited<ReturnType<typeof removeMember>>;
    try {
      result = await removeMember(id);
    } catch {
      result = { ok: false, reason: "network" };
    }
    if (!result.ok) {
      // The dialog closes and the alert at the top of the page says why.
      setRemovalFailure(result.reason);
      return;
    }
    // The toast lives in the layout: it stays after the page changes.
    showToast({ lead: name, text: brandText(it.removed), withoutNav: true });
    // `replace`: going back never returns to the page of someone who is gone.
    router.replace("/nest");
  }

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--membro">
      <div className="membro">
        {removalFailure ? (
          <Alert
            variant="errore"
            icon={failureIcon(removalFailure)}
            alertRef={failureRef}
            tabIndex={-1}
          >
            {t(
              removalFailure === "network"
                ? it.removeFailedNetwork
                : it.removeFailedServer,
              { name },
            )}
          </Alert>
        ) : null}

        <div className="testa-persona">
          <Avatar
            name={name}
            color={color}
            initials={initials}
            size="xl"
            nameShown
          />
          <div className="testa-persona__testi">
            <h1 className="testa-persona__nome">{name}</h1>
            <p className="testa-persona__sotto">{subtitle}</p>
          </div>
        </div>

        <div className="membro__azioni">
          <Button variant="tenue" href="/calendario/settimana">
            {it.calendarsLink}
          </Button>
        </div>

        <section className="membro__in-casa">
          <h2 className="t-sezione">{it.inHome}</h2>
          <List flush>
            {canChange ? (
              <ValueRow
                label={it.role}
                value={admin ? it.roleLineOrganizes : it.roleLineParticipates}
                action="change"
                popup
                onEdit={openRole}
              />
            ) : (
              <ValueRow
                label={it.role}
                value={admin ? it.roleLineOrganizes : it.roleLineParticipates}
              />
            )}
            {calendars.map((text) => (
              <ValueRow key={text} label={it.calendars} value={text} />
            ))}
            {since ? <ValueRow label={it.since} value={since} /> : null}
          </List>
        </section>

        <p className="membro__nota">{t(it.privateNote, { name })}</p>

        {canChange ? (
          <div className="membro__togli">
            <Button
              variant="pericolo"
              aria-haspopup="dialog"
              onClick={() => setConfirming(true)}
            >
              {t(it.remove, { name })}
            </Button>
          </div>
        ) : null}
      </div>

      {roleOpen ? (
        <Sheet
          open
          title={t(it.roleSheetTitle, { name })}
          onClose={() => setRoleOpen(false)}
          closeRequested={roleClosing}
          action={{
            label: it.roleSave,
            onClick: () => void saveRole(),
            busy: roleBusy,
          }}
        >
          {roleFailure ? (
            <Alert variant="errore" icon={failureIcon(roleFailure)}>
              {roleFailure === "network"
                ? it.roleFailedNetwork
                : it.roleFailedServer}
            </Alert>
          ) : null}
          <ChoiceGroup
            label={it.roleQuestion}
            variant="cards"
            value={roleChoice}
            onChange={setRoleChoice}
            busy={roleBusy}
            options={[
              {
                value: "admin",
                title: it.chooseOrganizes,
                line: it.chooseOrganizesLine,
              },
              {
                value: "member",
                title: it.chooseParticipates,
                line: it.chooseParticipatesLine,
              },
            ]}
          />
        </Sheet>
      ) : null}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={brandText(it.removeTitle, { name })}
        text={t(it.removeAdultText, { name })}
        actions={[
          {
            label: t(it.removeAction, { name }),
            variant: "pericolo-pieno",
            onClick: () => remove(),
          },
        ]}
      />
    </main>
  );
}
