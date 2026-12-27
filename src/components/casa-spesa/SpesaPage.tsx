"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { editHref, rememberOpener } from "@/components/aggiungi/coordination";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Chip, ChipGroup } from "@/components/ui/Chip/Chip";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { CheckRow, type CheckRowPerson } from "@/components/ui/List/CheckRow";
import { List } from "@/components/ui/List/List";
import { useRowPresence } from "@/components/ui/List/useRowPresence";
import { QuickAddField } from "@/components/ui/QuickAddField/QuickAddField";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { formatList, plural, t } from "@/lib/i18n";
import { haptic } from "@/lib/haptic";
import { ClearSheet, type ClearChoice, type ClearSnapshot } from "./ClearSheet";
import { it } from "./messages/it";
import {
  byCreation,
  byLastTaken,
  confirmText,
  FEW_THINGS_LIMIT,
  itemInfo,
  nameKey,
  splitQuickNames,
  type ShoppingItem,
  type ShoppingMember,
} from "./model";
import styles from "./spesa.module.css";
import { TITLE_FOCUS, type ShoppingList } from "./useShoppingList";

/**
 * The rows of «Da prendere» and «Prese». A row that was just toggled stays in
 * its list while it settles.
 */
export function splitShopping(
  items: ShoppingItem[],
  settling: ReadonlySet<string>,
) {
  return {
    toTake: items
      .filter((item) => (item.checkedAt === null) !== settling.has(item.key))
      .sort(byCreation),
    taken: items
      .filter((item) => (item.checkedAt !== null) !== settling.has(item.key))
      .sort(byLastTaken),
  };
}

const SKIP_LINK = "a.vai-al-contenuto";

const itemKey = (item: ShoppingItem) => item.key;

/**
 * Focus placed by the page, not by the person: until the field is used, the
 * first Tab still goes to «Vai al contenuto», as on every other page (#67).
 */
function focusKeepingSkipLink(input: HTMLInputElement) {
  input.focus();
  const events = ["keydown", "pointerdown", "blur"] as const;
  const handOver = (event: Event) => {
    events.forEach((name) => input.removeEventListener(name, handOver));
    if (!(event instanceof KeyboardEvent)) return;
    if (event.key !== "Tab" || event.shiftKey || input.value !== "") return;
    const link = document.querySelector<HTMLAnchorElement>(SKIP_LINK);
    if (!link) return;
    event.preventDefault();
    link.focus();
  };
  events.forEach((name) => input.addEventListener(name, handOver));
}

/** Rows drawn as skeletons: phone 3 rows of 72, computer 6 rows (board 06). */
function Loading({ desktop }: { desktop: boolean }) {
  const rows = desktop ? 6 : 3;
  return (
    <div aria-busy="true" aria-live="polite" data-testid="spesa-caricamento">
      <VisuallyHidden>{it.loading}</VisuallyHidden>
      <div aria-hidden="true">
        {desktop ? null : <div className={cx("skeleton", styles.skBar)} />}
        <div className={styles.skRows}>
          {Array.from({ length: rows }, (_, index) => (
            <div className={styles.skRow} key={index}>
              <div className={cx("skeleton", styles.skCircle)} />
              <div className={styles.skText}>
                <Skeleton shape="testo" />
                <Skeleton shape="testo-corto" />
              </div>
              {desktop ? null : (
                <div className={cx("skeleton", styles.skAvatar)} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * What goes inside the «Spesa» column: «Svuota», the title with the + (phone),
 * the field, the things to buy, «Prese» and the states. The column is the one
 * of `CasaLayout` (`.casa-colonna`), drawn by the page of Casa.
 */
export function SpesaColumn({
  list,
  quick,
  onQuickChange,
  desktop,
}: {
  list: ShoppingList;
  quick: string;
  onQuickChange: (value: string) => void;
  desktop: boolean;
}) {
  const router = useRouter();
  const { status, items, members, settling } = list;
  const [open, setOpen] = useState(false);
  const [clearing, setClearing] = useState<ClearSnapshot | null>(null);
  const [confirming, setConfirming] = useState<ClearSnapshot | null>(null);
  const fieldId = useId();
  const plusRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const membersById = useMemo(
    () => new Map(members.map((member) => [member.id, member])),
    [members],
  );
  // What the list holds now: numbers and actions follow it at once.
  const live = useMemo(() => splitShopping(items, settling), [items, settling]);
  // What is drawn: a removed row stays while it fades out (540 §2), and the
  // empty states wait for it.
  const { rows, presenceOf, endPresence } = useRowPresence(items, itemKey);
  const { toTake, taken } = splitShopping(rows, settling);
  const isEmpty = toTake.length === 0 && taken.length === 0;
  const ready = status === "ready";

  // The field of the phone opens with the focus in it.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // The computer: with an empty list the field has the focus from the start.
  // Decided on the data, not on the drawn rows: after the fade it would take
  // the focus away from who has just placed it (the title, after «Elimina»).
  const noItems = items.length === 0;
  const focusedEmpty = useRef(false);
  useEffect(() => {
    if (desktop && ready && noItems && !focusedEmpty.current) {
      focusedEmpty.current = true;
      // Never take the focus back from someone already on «Vai al contenuto».
      if (document.activeElement?.matches(SKIP_LINK)) return;
      if (inputRef.current) focusKeepingSkipLink(inputRef.current);
    }
  }, [desktop, ready, noItems]);

  // «Riprova» worked: the button is gone and the focus goes to the title.
  const lastStatus = useRef(status);
  useEffect(() => {
    if (lastStatus.current === "error" && status === "ready") {
      titleRef.current?.focus();
    }
    lastStatus.current = status;
  }, [status]);

  const closeField = () => {
    setOpen(false);
    plusRef.current?.focus();
  };

  // After «Svuota» the button can be gone or going (empty list): the focus is
  // not lost, it goes to the title (phone) or to the field (computer). Done in
  // an effect, after the sheet or the dialog has given the focus back.
  const focusAfterClear = useRef(false);
  const keepFocus = () => {
    focusAfterClear.current = true;
  };
  useEffect(() => {
    if (!focusAfterClear.current || clearing || confirming) return;
    focusAfterClear.current = false;
    const active = document.activeElement;
    // With an empty list «Svuota» leaves with the last row: move now.
    if (items.length > 0 && active && active !== document.body) return;
    if (desktop) inputRef.current?.focus();
    else titleRef.current?.focus();
  });

  const pets = members.filter((member) => member.kind === "pet");
  const inList = new Set(toTake.map((item) => nameKey(item.name)));
  const chips = [
    it.common.thing1,
    it.common.thing2,
    it.common.thing3,
    it.common.thing4,
    it.common.thing5,
    it.common.thing6,
    ...pets.map((pet) => t(it.common.pet, { name: pet.name })),
  ].filter((name) => !inList.has(nameKey(name)));
  const showChips = desktop
    ? toTake.length < FEW_THINGS_LIMIT && chips.length > 0
    : open && chips.length > 0;

  const addChip = (name: string) => {
    list.addItems([name]);
    inputRef.current?.focus();
  };

  const openEditor = (item: ShoppingItem) => {
    rememberOpener({
      kind: "shopping",
      id: item.id,
      primary: `[data-edit-id="${CSS.escape(item.id)}"]`,
      fallbacks: [
        TITLE_FOCUS,
        desktop ? '[data-casa-column="spesa"] h2' : "h1",
      ],
    });
    router.push(editHref("spesa", item.id));
  };

  const openClear = () => {
    // The last rows are still fading out: there is nothing to empty.
    if (items.length === 0) return;
    // Emptied by hand: the focus is placed by `keepFocus`, not by the rule of
    // the list that is empty from the start.
    focusedEmpty.current = true;
    setClearing({
      toTake: live.toTake.length,
      taken: live.taken.length,
      takenKeys: live.taken.map((item) => item.key),
    });
  };

  const closeClear = (chosen: ClearChoice | null) => {
    const snapshot = clearing;
    setClearing(null);
    if (chosen === "all" && snapshot) setConfirming(snapshot);
    else keepFocus();
  };

  const renderRow = (item: ShoppingItem, inTaken: boolean) => {
    const carers = item.assigneeIds.flatMap((id) => membersById.get(id) ?? []);
    const author = item.authorId ? membersById.get(item.authorId) : undefined;
    const shown: ShoppingMember[] =
      carers.length > 0 ? carers : author ? [author] : [];
    // «Prese» on the computer has no circles.
    const people: CheckRowPerson[] =
      inTaken && desktop
        ? []
        : shown.map((member) => ({ name: member.name, color: member.color }));
    const checked = item.checkedAt !== null;
    const waiting = list.offline && list.pending.has(item.key);
    return (
      <CheckRow
        key={item.key}
        checked={checked}
        done={inTaken}
        onCheckedChange={() => list.toggleItem(item.key)}
        checkLabel={t(checked ? it.uncheck : it.check, { name: item.name })}
        title={item.name}
        onOpen={
          inTaken || item.id.startsWith("tmp-")
            ? undefined
            : () => openEditor(item)
        }
        openLabel={t(it.edit, { name: item.name })}
        info={itemInfo(item, waiting)}
        hiddenText={
          carers.length > 0
            ? t(plural(it.carers, carers.length), {
                names: formatList(carers.map((member) => member.name)),
              })
            : undefined
        }
        people={people}
        itemKey={item.key}
        editId={item.id}
        presence={presenceOf(item.key)}
        onPresenceEnd={() => endPresence(item.key)}
        data-testid="spesa-riga"
      />
    );
  };

  const count = ready ? live.toTake.length : 0;
  const clearButton =
    ready && !isEmpty ? (
      <Button
        variant="link"
        aria-haspopup="dialog"
        onClick={openClear}
        data-testid="spesa-svuota"
      >
        {it.clear.open}
      </Button>
    ) : null;

  const title = (
    <div
      className={cx(
        "titolo-gruppo",
        !(clearButton && !desktop) && styles.titleFirst,
      )}
    >
      <h2
        className="titolo-gruppo__titolo"
        tabIndex={-1}
        ref={titleRef}
        data-focus="spesa-heading"
      >
        {it.title}
        {count > 0 ? (
          <>
            {" "}
            {desktop ? (
              <span className="titolo-gruppo__conto">
                {t(it.countDesktop, { count })}
              </span>
            ) : (
              <>
                <span className="titolo-gruppo__conto">{count}</span>
                <VisuallyHidden>{it.countHidden}</VisuallyHidden>
              </>
            )}
          </>
        ) : null}
      </h2>
      {desktop ? (
        clearButton
      ) : (
        <IconButton
          icon="plus"
          className="btn-icona--pieno"
          aria-label={it.add}
          expanded={open}
          controls={fieldId}
          buttonRef={plusRef}
          onClick={() => (open ? closeField() : setOpen(true))}
          data-testid="spesa-piu"
        />
      )}
    </div>
  );

  const field =
    desktop || open ? (
      <QuickAddField
        layout={desktop ? "computer" : "telefono"}
        label={it.add}
        placeholder={desktop ? undefined : it.addPlaceholderPhone}
        shortcutHint={desktop ? "N" : undefined}
        id={fieldId}
        inputRef={inputRef}
        value={quick}
        onChange={onQuickChange}
        onSubmit={(text) => list.addItems(splitQuickNames(text))}
        onEscape={desktop ? undefined : closeField}
        data-testid="spesa-campo"
      />
    ) : null;

  if (status === "error") {
    // Only the computer gets here: the phone shows the error of the page.
    return (
      <>
        {title}
        <div data-testid="spesa-errore">
          <Alert
            variant="errore"
            action={
              <Button
                variant="link"
                loading={list.retrying}
                onClick={list.retry}
              >
                {it.retry}
              </Button>
            }
          >
            {it.loadError}
          </Alert>
        </div>
      </>
    );
  }

  if (status === "loading") {
    return (
      <>
        {title}
        {field}
        <Loading desktop={desktop} />
      </>
    );
  }

  const chipsBlock = showChips ? (
    <div className={styles.chips}>
      <ChipGroup
        scroll={!desktop}
        aria-label={it.common.label}
        data-testid="spesa-piu-comuni"
      >
        {chips.map((name) => (
          <Chip
            key={name}
            action
            aria-label={t(it.common.chip, { name })}
            onClick={() => addChip(name)}
          >
            {name}
          </Chip>
        ))}
      </ChipGroup>
    </div>
  ) : null;
  const after = showChips ? styles.afterChips : undefined;

  const hasField = desktop || open;

  return (
    <>
      {desktop ? null : clearButton ? (
        <div className={styles.clearRow}>{clearButton}</div>
      ) : null}
      {title}
      {field}
      {chipsBlock}

      {isEmpty ? (
        <div
          className={cx(
            "vuoto-nudo",
            styles.empty,
            after && styles.emptyAfterChips,
          )}
          data-testid="spesa-vuoto"
        >
          <Icon name="shopping-cart" size="xl" className="vuoto-nudo__icona" />
          <h3 className="vuoto-nudo__titolo">
            {desktop ? it.empty.titleDesktop : it.empty.title}
          </h3>
          <p className="vuoto-nudo__testo">
            {desktop ? it.empty.textDesktop : it.empty.text}
          </p>
          {desktop || hasField ? null : (
            <div className="vuoto-nudo__azione">
              <Button
                variant="secondary"
                aria-controls={fieldId}
                onClick={() => setOpen(true)}
                data-testid="spesa-vuoto-aggiungi"
              >
                {it.add}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          {toTake.length > 0 ? (
            <div
              className={cx(styles.toTake, after)}
              data-testid="spesa-da-prendere"
            >
              <List flush>{toTake.map((item) => renderRow(item, false))}</List>
            </div>
          ) : (
            <div
              className={cx("riquadro-nest", after)}
              data-testid="spesa-tutto-preso"
            >
              <Icon name="circle-check" size="l" />
              <p className="riquadro-nest__titolo">{it.allTaken}</p>
            </div>
          )}
          {taken.length > 0 ? (
            <section className="gruppo-righe" data-testid="spesa-presi">
              <h3
                className="titoletto-gruppo"
                aria-label={plural(it.taken.read, taken.length)}
              >
                {it.taken.title}
                <span aria-hidden="true">{it.taken.separator}</span>
                {taken.length}
              </h3>
              <List flush>{taken.map((item) => renderRow(item, true))}</List>
              <p className={styles.note}>{it.taken.note}</p>
            </section>
          ) : null}
        </>
      )}

      {clearing ? (
        <ClearSheet
          snapshot={clearing}
          offline={list.offline}
          onTakeOut={() => list.clearTaken(clearing.takenKeys)}
          onClose={closeClear}
        />
      ) : null}
      <ConfirmDialog
        open={confirming !== null}
        onClose={() => {
          setConfirming(null);
          keepFocus();
        }}
        title={it.confirm.title}
        text={
          confirming ? confirmText(confirming.toTake, confirming.taken) : ""
        }
        actions={[
          {
            label: it.confirm.action,
            variant: "pericolo-pieno",
            onClick: async () => {
              haptic("leggera");
              await list.clearAll();
            },
          },
        ]}
        data-testid="spesa-conferma"
      />
    </>
  );
}
