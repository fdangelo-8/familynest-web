"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import {
  addChildOrPet,
  cancelInvitation,
  prepareInvitation,
} from "@/app/(app)/nest/actions";
import {
  BAR_SUBTITLE_ID,
  BarAction,
  BarSubtitle,
} from "@/components/ui/AppFrame/BarAction";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import {
  AddMemberSheet,
  type AddMemberResult,
  type AddMemberValues,
} from "@/components/ui/MemberSheet/AddMemberSheet";
import { Tile, TileGrid } from "@/components/ui/Tile/Tile";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { Tooltip } from "@/components/ui/Tooltip/Tooltip";
import { useIsDesktop } from "@/components/ui/overlay";
import { brandText, yourNest } from "@/lib/brand";
import { HOUSEHOLD_FULL_MESSAGE } from "@/lib/household-limits";
import { t } from "@/lib/i18n";
import { InviteFlow, ResendWindow, SendSheet } from "./InviteFlow";
import { it } from "./messages/it";
import {
  cancelText,
  type NestData,
  type NestInviteRow,
  type NestMemberRow,
} from "./model";

function subscribeOnline(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

/** False while the browser knows it is offline. The server cannot know: online. */
function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

type Invitation = { memberId: string; name: string; token: string };
type Pending = {
  refs: ReadonlyArray<RefObject<HTMLElement | null>>;
  /** The data the page had when the action ended: the focus waits for newer ones */
  data: NestData;
};

/** Title of a group: the `h2` with the number inside, and the + on the right when there is one. */
function GroupTitle({
  title,
  count,
  titleRef,
  children,
}: {
  title: string;
  count?: number;
  titleRef?: RefObject<HTMLHeadingElement | null>;
  children?: ReactNode;
}) {
  return (
    <div className="titolo-gruppo">
      <h2 className="titolo-gruppo__titolo" ref={titleRef} tabIndex={-1}>
        {title}
        {count !== undefined ? (
          <>
            {" "}
            <span className="titolo-gruppo__conto">{count}</span>
          </>
        ) : null}
      </h2>
      {children}
    </div>
  );
}

/** The + of a group: full on the phone, round with a thin edge on the computer. */
function PlusButton({
  label,
  desktop,
  buttonRef,
  onClick,
}: {
  label: string;
  desktop: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onClick: () => void;
}) {
  return (
    <Tooltip label={label} suppressed={!desktop}>
      <button
        ref={buttonRef}
        type="button"
        className={desktop ? "btn-icona" : "btn-icona btn-icona--pieno"}
        aria-label={label}
        aria-haspopup="dialog"
        onClick={onClick}
      >
        <Icon name="plus" size="l" />
      </button>
    </Tooltip>
  );
}

function avatarOf(row: NestMemberRow | NestInviteRow) {
  return { name: row.name, color: row.color, initials: row.initials };
}

/** People or animals: rows on the phone, tiles on the computer. */
function Members({
  rows,
  desktop,
  label,
}: {
  rows: ReadonlyArray<NestMemberRow>;
  desktop: boolean;
  label: string;
}) {
  if (desktop) {
    return (
      <TileGrid columns={4} listLabel={label}>
        {rows.map((row) => (
          <Tile
            key={row.id}
            href={row.href}
            avatar={avatarOf(row)}
            title={row.name}
            line={row.line ?? undefined}
          />
        ))}
      </TileGrid>
    );
  }
  return (
    <List flush>
      {rows.map((row) => (
        <ListRow
          key={row.id}
          href={row.href}
          avatar={avatarOf(row)}
          title={row.name}
          text={row.line ?? undefined}
          arrow
        />
      ))}
    </List>
  );
}

export function NestView({ data }: { data: NestData }) {
  const router = useRouter();
  const { showToast } = useToast();
  const desktop = useIsDesktop();
  const online = useOnline();

  const [inviting, setInviting] = useState(false);
  const [adding, setAdding] = useState<"child" | "pet" | null>(null);
  const [resend, setResend] = useState<Invitation | null>(null);
  const [cancelling, setCancelling] = useState<NestInviteRow | null>(null);
  const [cancelFailure, setCancelFailure] = useState<
    "network" | "server" | null
  >(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const peoplePlus = useRef<HTMLButtonElement>(null);
  const animalsPlus = useRef<HTMLButtonElement>(null);
  const peopleTitle = useRef<HTMLHeadingElement>(null);
  const waitingTitle = useRef<HTMLHeadingElement>(null);
  const animalsTitle = useRef<HTMLHeadingElement>(null);
  const pending = useRef<Pending | null>(null);

  const overlayOpen =
    inviting || adding !== null || resend !== null || cancelling !== null;

  // The focus goes where the action leads, once the page has read the Nest
  // again and the sheet or the dialog has left.
  useEffect(() => {
    const wanted = pending.current;
    if (!wanted || wanted.data === data || overlayOpen) return;
    const target = wanted.refs.find((ref) => ref.current)?.current;
    if (target) {
      pending.current = null;
      target.focus();
    }
  }, [data, overlayOpen]);

  function focusAfterRefresh(...refs: RefObject<HTMLElement | null>[]) {
    pending.current = { refs, data };
    router.refresh();
  }

  function full(): boolean {
    if (!data.full) return false;
    showToast({ text: HOUSEHOLD_FULL_MESSAGE, icon: null, withoutNav: true });
    return true;
  }

  function openInvite() {
    pending.current = null;
    if (!full()) setInviting(true);
  }

  function openAdd(kind: "child" | "pet") {
    pending.current = null;
    if (!full()) setAdding(kind);
  }

  async function saveMember(values: AddMemberValues): Promise<AddMemberResult> {
    const result = await addChildOrPet({
      kind: values.kind,
      name: values.name,
      color: values.color,
      birthDate: values.birthDate,
      species: values.species,
    });
    return result.ok ? { ok: true } : { ok: false, reason: result.reason };
  }

  async function sendAgain(row: NestInviteRow) {
    if (busyId) return;
    setBusyId(row.id);
    let result: Awaited<ReturnType<typeof prepareInvitation>>;
    try {
      result = await prepareInvitation(row.id);
    } catch {
      result = { ok: false, reason: "network" };
    }
    setBusyId(null);
    if (!result.ok) {
      showToast({
        text:
          result.reason === "network"
            ? it.prepareFailedNetwork
            : it.prepareFailedServer,
        icon: null,
        withoutNav: true,
      });
      return;
    }
    setResend({ memberId: row.id, name: row.name, token: result.token });
  }

  async function confirmCancel(row: NestInviteRow): Promise<boolean> {
    setCancelFailure(null);
    let result: Awaited<ReturnType<typeof cancelInvitation>>;
    try {
      result = await cancelInvitation(row.id);
    } catch {
      result = { ok: false, reason: "network" };
    }
    if (!result.ok) {
      setCancelFailure(result.reason);
      return false;
    }
    showToast({ text: it.cancelled, icon: null, withoutNav: true });
    focusAfterRefresh(waitingTitle, peopleTitle);
    return true;
  }

  const peopleCount = data.people.length;
  // «Persone» has the + on the phone, and it is «Invita una persona» only for
  // who organizes; the others add a child or a pet from the same +.
  const peoplePlusLabel = data.admin ? it.inviteSomeone : it.addChildOrPet;
  const showPeoplePlus = !desktop && data.state === "full";
  const showAnimals = data.state === "full";

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--nest">
      {desktop ? <BarSubtitle>{data.barLine}</BarSubtitle> : null}
      {desktop && data.admin ? (
        <BarAction
          icon="plus"
          label={it.inviteSomeone}
          variant="primary"
          aria-haspopup="dialog"
          onClick={openInvite}
        />
      ) : null}

      <div className="nest">
        {online ? null : (
          <Alert variant="offline" className="nest__avviso">
            {brandText(it.offlineText)}
          </Alert>
        )}

        <h1
          className={
            desktop
              ? "t-titolo-pagina nest__titolo visivamente-nascosto"
              : "t-titolo-pagina nest__titolo"
          }
          aria-describedby={desktop ? BAR_SUBTITLE_ID : undefined}
        >
          {yourNest()}
        </h1>

        <section className="nest__gruppo">
          <GroupTitle
            title={it.people}
            count={peopleCount}
            titleRef={peopleTitle}
          >
            {showPeoplePlus ? (
              <PlusButton
                label={peoplePlusLabel}
                desktop={false}
                buttonRef={peoplePlus}
                onClick={() => (data.admin ? openInvite() : openAdd("child"))}
              />
            ) : null}
          </GroupTitle>
          <Members rows={data.people} desktop={desktop} label={it.people} />
        </section>

        {data.state === "alone" ? (
          <div className="riquadro-nest nest__riquadro">
            <Icon name="users" size="l" />
            <h3 className="riquadro-nest__titolo">{it.aloneTitle}</h3>
            <p className="riquadro-nest__testo">{it.aloneText}</p>
            {desktop ? (
              <Button
                variant="secondary"
                icon="plus"
                aria-haspopup="dialog"
                onClick={() => openAdd("child")}
              >
                {it.addChildOrPet}
              </Button>
            ) : null}
          </div>
        ) : null}
        {data.state === "alone" && !desktop ? (
          <div className="nest__riquadro-azioni">
            <Button
              icon="user-plus"
              full
              aria-haspopup="dialog"
              onClick={openInvite}
            >
              {it.inviteSomeone}
            </Button>
            <Button
              variant="secondary"
              icon="plus"
              full
              aria-haspopup="dialog"
              onClick={() => openAdd("child")}
            >
              {it.addChildOrPet}
            </Button>
          </div>
        ) : null}

        {data.state === "couple" ? (
          <p className="nest__frase">{it.coupleEqual}</p>
        ) : null}

        {data.invites.length > 0 ? (
          <section className="nest__gruppo">
            <GroupTitle
              title={it.waiting}
              count={data.invites.length}
              titleRef={waitingTitle}
            />
            {desktop ? (
              <>
                <TileGrid columns={4} listLabel={it.waiting}>
                  {data.invites.map((row) => (
                    <Tile
                      key={row.id}
                      variant="pending"
                      avatar={avatarOf(row)}
                      title={row.name}
                      line={row.line}
                    />
                  ))}
                </TileGrid>
                {/* Outside the tile: the two commands sit on one row and the
                    sentence is as wide as its text, as in the design (02) */}
                {data.invites
                  .filter((row) => row.actions)
                  .map((row) => (
                    <div key={row.id} className="nest__invito">
                      <InviteActions
                        row={row}
                        busy={busyId === row.id}
                        onSend={() => void sendAgain(row)}
                        onCancel={() => {
                          setCancelFailure(null);
                          setCancelling(row);
                        }}
                      />
                    </div>
                  ))}
              </>
            ) : (
              data.invites.map((row) => (
                <div key={row.id} className="nest__invito">
                  <List flush>
                    <ListRow
                      avatar={avatarOf(row)}
                      title={row.name}
                      text={row.line}
                    />
                  </List>
                  <InviteActions
                    row={row}
                    busy={busyId === row.id}
                    onSend={() => void sendAgain(row)}
                    onCancel={() => {
                      setCancelFailure(null);
                      setCancelling(row);
                    }}
                  />
                </div>
              ))
            )}
          </section>
        ) : null}

        {showAnimals ? (
          <section className="nest__gruppo">
            <GroupTitle
              title={it.animals}
              count={data.pets.length > 0 ? data.pets.length : undefined}
              titleRef={animalsTitle}
            >
              <PlusButton
                label={it.addChildOrPet}
                desktop={desktop}
                buttonRef={animalsPlus}
                onClick={() => openAdd("pet")}
              />
            </GroupTitle>
            {data.pets.length > 0 ? (
              <Members rows={data.pets} desktop={desktop} label={it.animals} />
            ) : (
              <p className="nest__vuoto">{it.noAnimals}</p>
            )}
          </section>
        ) : null}

        {data.state !== "alone" ? (
          <List flush className="nest__fondo">
            {data.proposals ? (
              <ListRow
                href="/propositi"
                icon="flag"
                title={it.proposals}
                arrow
              />
            ) : null}
            <ListRow
              href="/impostazioni"
              icon="settings"
              title={brandText(it.settings)}
              text={desktop ? it.settingsLine : undefined}
              arrow
            />
          </List>
        ) : null}

        {data.state === "couple" ? (
          <section className="nest__cresce">
            <h2 className="nest__cresce-titolo">{it.growTitle}</h2>
            <p className="nest__cresce-testo">{it.growText}</p>
            <div className="nest__riquadro-azioni">
              <Button
                variant="secondary"
                full
                icon="plus"
                aria-haspopup="dialog"
                onClick={() => openAdd("child")}
              >
                {it.addChildOrPet}
              </Button>
              {!desktop && data.admin ? (
                <Button
                  variant="secondary"
                  full
                  icon="user-plus"
                  aria-haspopup="dialog"
                  onClick={openInvite}
                >
                  {it.inviteSomeone}
                </Button>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>

      {inviting ? (
        <InviteFlow
          taken={data.taken}
          desktop={desktop}
          onFinish={(memberId) => {
            setInviting(false);
            if (!memberId) return;
            // Computer: the focus goes back to «Invita una persona» of the bar
            // (the window gives it back); phone: the + of «Persone» (CA-15).
            if (desktop) router.refresh();
            else focusAfterRefresh(peoplePlus, peopleTitle);
          }}
        />
      ) : null}

      {resend && desktop ? (
        <ResendWindow
          invitation={resend}
          onClose={() => {
            setResend(null);
            router.refresh();
          }}
        />
      ) : null}
      {resend && !desktop ? (
        <SendSheet
          invitation={resend}
          onClose={() => {
            setResend(null);
            router.refresh();
          }}
        />
      ) : null}

      {adding ? (
        <AddMemberSheet
          open
          title={it.addChildOrPet}
          kinds={["child", "pet"]}
          defaultKind={adding}
          taken={data.taken}
          onClose={() => setAdding(null)}
          onSave={saveMember}
          onSaved={(values) => {
            showToast({ text: it.added, icon: null, withoutNav: true });
            if (values.kind === "pet") {
              focusAfterRefresh(animalsPlus, animalsTitle);
            } else {
              focusAfterRefresh(peoplePlus, peopleTitle);
            }
          }}
        />
      ) : null}

      <ConfirmDialog
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        title={t(it.cancelTitle, { name: cancelling?.name ?? "" })}
        text={cancelling ? cancelText(cancelling.color) : ""}
        errorText={
          cancelFailure === "network"
            ? it.cancelFailedNetwork
            : it.cancelFailedServer
        }
        actions={[
          {
            label: it.cancelInvite,
            variant: "pericolo-pieno",
            onClick: () => (cancelling ? confirmCancel(cancelling) : false),
          },
        ]}
      />
    </main>
  );
}

function InviteActions({
  row,
  busy,
  onSend,
  onCancel,
}: {
  row: NestInviteRow;
  busy: boolean;
  onSend: () => void;
  onCancel: () => void;
}) {
  if (!row.actions) return null;
  const first = row.actions.first;
  return (
    <>
      <div className="nest__invito-azioni">
        <Button
          variant="tenue"
          loading={busy}
          aria-haspopup="dialog"
          aria-label={t(first ? it.sendFirstTo : it.sendAgainTo, {
            name: row.name,
          })}
          onClick={onSend}
        >
          {first ? it.sendFirst : it.sendAgain}
        </Button>
        <Button
          variant="link"
          aria-haspopup="dialog"
          aria-label={t(it.cancelInviteTo, { name: row.name })}
          onClick={onCancel}
        >
          {it.cancelInvite}
        </Button>
      </div>
      <p className="nest__nota">{row.actions.note}</p>
    </>
  );
}
