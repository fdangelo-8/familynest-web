"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { editHref, rememberOpener } from "@/components/aggiungi/coordination";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { CheckRow, type CheckRowPerson } from "@/components/ui/List/CheckRow";
import { List } from "@/components/ui/List/List";
import { PageError } from "@/components/ui/PageError/PageError";
import { QuickAddField } from "@/components/ui/QuickAddField/QuickAddField";
import { SegmentedControl } from "@/components/ui/SegmentedControl/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { readCasaView, writeCasaView, type CasaView } from "@/lib/casa-view";
import { compareText, t } from "@/lib/i18n";
import { it } from "./messages/it";
import {
  buildLayout,
  hiddenCarers,
  isShownOpen,
  openCountText,
  rowInfo,
  type OpenGroup,
  type PageTodo,
  type TodoMember,
} from "./model";
import { TITLE_FOCUS, type Todos } from "./useTodos";

/** Marks the title the focus can land on (`useTodos` and the page look for it). */
export const TODO_HEADING = TITLE_FOCUS;

/* The chosen view lives in this browser (`casa.view`); the server renders the
   first one and the browser reads the saved one without a flash. */
const viewListeners = new Set<() => void>();

function subscribeView(notify: () => void): () => void {
  viewListeners.add(notify);
  window.addEventListener("storage", notify);
  return () => {
    viewListeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

function useCasaView(): [CasaView, (view: CasaView) => void] {
  const view = useSyncExternalStore(
    subscribeView,
    readCasaView,
    (): CasaView => "persona",
  );
  const choose = useCallback((next: CasaView) => {
    writeCasaView(next);
    viewListeners.forEach((notify) => notify());
  }, []);
  return [view, choose];
}

function Loading() {
  return (
    <div aria-busy="true" aria-live="polite" data-testid="da-fare-caricamento">
      <VisuallyHidden>{it.loading}</VisuallyHidden>
      <div className="gruppo-skeleton" aria-hidden="true">
        <Skeleton shape="testo-corto" />
        <Skeleton shape="grande" />
      </div>
    </div>
  );
}

function GroupTitle({ group }: { group: OpenGroup }) {
  const count = group.rows.length;
  const name =
    group.kind === "person"
      ? (group.member?.name ?? "")
      : group.kind === "anyone"
        ? it.group.anyone
        : group.kind === "thisWeek"
          ? it.group.thisWeek
          : it.group.later;
  return (
    <h3
      className="titoletto-gruppo"
      aria-label={t(it.group.read, { name, count })}
    >
      {name}
      <span aria-hidden="true">{it.group.separator}</span>
      {count}
    </h3>
  );
}

/**
 * What goes inside the column of «Da fare»: the selector of the view, the
 * title with the + (phone), the field, the groups, «Fatte questa settimana»
 * and the states. The column is the one of `CasaLayout` (`.casa-colonna`).
 */
export function TodoColumn({
  list,
  quick,
  onQuickChange,
  desktop,
}: {
  list: Todos;
  quick: string;
  onQuickChange: (value: string) => void;
  desktop: boolean;
}) {
  const router = useRouter();
  const [view, chooseView] = useCasaView();
  const [open, setOpen] = useState(false);
  const fieldId = useId();
  const plusRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { status, todos, members, settling, pending, now, meMemberId } = list;

  const membersById = useMemo(
    () => new Map<string, TodoMember>(members.map((m) => [m.id, m])),
    [members],
  );
  const layout = useMemo(
    () => buildLayout(todos, { view, settling, members, now }),
    [todos, view, settling, members, now],
  );
  const adults = members.filter((member) => member.kind === "adult").length;

  // The field of the phone opens with the focus in it.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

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

  const openEditor = (todo: PageTodo, groupKey: string) => {
    rememberOpener({
      kind: "todos",
      id: todo.id,
      primary: `[data-edit-id="${CSS.escape(todo.id)}"]`,
      // The title of its group; when the group is gone, the h1 of the page.
      fallbacks: [`[data-group="${CSS.escape(groupKey)}"] h3`, "h1"],
    });
    router.push(editHref("da-fare", todo.id));
  };

  const renderRow = (
    todo: PageTodo,
    context: {
      groupKey: string;
      groupKind: OpenGroup["kind"];
      person: TodoMember | null;
    },
  ) => {
    const shownOpen = isShownOpen(todo, settling);
    const done = todo.doneAt !== null;
    // Alphabetical, as the groups are: the order of the database means nothing.
    const carers = todo.assigneeIds
      .flatMap((id) => membersById.get(id) ?? [])
      .sort((a, b) => compareText(a.name, b.name));
    // Open rows: the person of the group (all of them by date). Done rows:
    // the people, but not on the computer.
    let circles: TodoMember[] = [];
    if (!shownOpen) circles = desktop ? [] : carers;
    else if (view === "scadenza") circles = carers;
    else if (context.person) circles = [context.person];
    const people: CheckRowPerson[] = circles.map((member) => ({
      name: member.name,
      color: member.color,
    }));
    const info = rowInfo(todo, {
      shownOpen,
      groupKind: context.groupKind,
      now,
      membersById,
      meMemberId,
      pending: list.offline && pending.has(todo.key),
    });
    return (
      <CheckRow
        key={todo.key}
        checked={done}
        done={done}
        onCheckedChange={() => list.toggleTodo(todo.key)}
        checkLabel={t(done ? it.uncheck : it.check, { title: todo.title })}
        title={todo.title}
        onOpen={
          todo.id.startsWith("tmp-")
            ? undefined
            : () => openEditor(todo, context.groupKey)
        }
        openLabel={t(it.edit, { title: todo.title })}
        info={info.text}
        infoTone={info.urgent ? "allerta" : undefined}
        hiddenText={hiddenCarers(circles.map((member) => member.name))}
        locked={todo.isPrivate}
        people={people}
        itemKey={todo.key}
        editId={todo.id}
        data-testid="da-fare-riga"
      />
    );
  };

  const selector = (
    <div className="contenitore-selettore">
      <SegmentedControl<CasaView>
        aria-label={it.view.label}
        className="selettore--vista"
        value={view}
        options={[
          { value: "persona", label: it.view.byPerson },
          { value: "scadenza", label: it.view.byDate },
        ]}
        onChange={(next) => {
          if (next === view) return;
          chooseView(next);
          list.announce(
            t(it.view.announce, {
              view: next === "persona" ? it.view.byPerson : it.view.byDate,
              count: layout.openCount,
            }),
          );
        }}
      />
    </div>
  );

  const count = status === "ready" ? layout.openCount : 0;
  const title = (
    <div className="titolo-gruppo">
      <h2
        className="titolo-gruppo__titolo"
        tabIndex={-1}
        ref={titleRef}
        data-focus="todo-heading"
      >
        {it.title}
        {count > 0 ? (
          <>
            {" "}
            <span className="titolo-gruppo__conto">
              {desktop ? openCountText(count) : count}
            </span>
          </>
        ) : null}
      </h2>
      {desktop ? null : (
        <IconButton
          icon="plus"
          className="btn-icona--pieno"
          aria-label={it.add}
          expanded={open}
          controls={fieldId}
          buttonRef={plusRef}
          onClick={() => (open ? closeField() : setOpen(true))}
          data-testid="da-fare-piu"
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
        onSubmit={list.addTodo}
        onEscape={desktop ? undefined : closeField}
        data-testid="da-fare-campo"
      />
    ) : null;

  if (status === "error" && !desktop) {
    return (
      <>
        {selector}
        <PageError
          onRetry={list.retry}
          retrying={list.retrying}
          data-testid="da-fare-errore"
        />
      </>
    );
  }

  if (status === "error") {
    return (
      <>
        {selector}
        {title}
        <div data-testid="da-fare-errore">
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
        {selector}
        {title}
        {field}
        <Loading />
      </>
    );
  }

  const nothingToDo = layout.openCount === 0;
  const closed = layout.done.length > 0;
  const emptyText = [
    closed ? (adults === 1 ? it.empty.closedOne : it.empty.closedMany) : null,
    desktop ? it.empty.howDesktop : it.empty.howPhone,
  ]
    .filter((part) => part !== null)
    .join(" ");

  return (
    <>
      {selector}
      {title}
      {field}
      {nothingToDo ? (
        <div className="riquadro-nest" data-testid="da-fare-vuoto">
          <Icon name="circle-check" size="l" />
          <p className="riquadro-nest__titolo">{it.empty.title}</p>
          <p className="riquadro-nest__testo">{emptyText}</p>
        </div>
      ) : (
        layout.groups.map((group) => (
          <section
            key={group.key}
            className="gruppo-righe"
            data-group={group.key}
            data-testid="da-fare-gruppo"
          >
            <GroupTitle group={group} />
            <List flush>
              {group.rows.map((todo) =>
                renderRow(todo, {
                  groupKey: group.key,
                  groupKind: group.kind,
                  person: group.member,
                }),
              )}
            </List>
          </section>
        ))
      )}
      {closed ? (
        <section
          className="gruppo-righe"
          data-group="done"
          data-testid="da-fare-fatte"
        >
          <h3 className="titoletto-gruppo">{it.group.done}</h3>
          <List flush>
            {layout.done.map((todo) =>
              renderRow(todo, {
                groupKey: "done",
                groupKind: "later",
                person: null,
              }),
            )}
          </List>
        </section>
      ) : null}
    </>
  );
}
