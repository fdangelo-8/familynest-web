"use client";

import type { ReactNode, Ref } from "react";
import { it as weekIt } from "@/components/settimana/messages/it";
import type { WeekPerson } from "@/components/settimana/model";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { cx } from "@/components/ui/cx";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { Menu } from "@/components/ui/Menu/Menu";
import {
  SectionSwitcher,
  type SectionSwitcherItem,
} from "@/components/ui/SegmentedControl/SectionSwitcher";
import { hasAppRoute } from "@/lib/app-routes";
import { t } from "@/lib/i18n";
import { memberColorClass } from "@/lib/member-colors";
import { it } from "./messages/it";

/** The turns (B9): the button appears when the page exists. */
const TURNS_HREF = "/turni";

export type PeoplePicker =
  /** Lens «Io»: only my circle, not a command */
  | { kind: "me"; person: WeekPerson | null }
  /** Lens «Nest»: the filter of A4, as circles or as «Chi vedo» */
  | {
      kind: "nest";
      people: readonly WeekPerson[];
      /** Empty means «Tutti» */
      chosen: readonly string[];
      compact: boolean;
      onToggle: (id: string) => void;
      onCheck: (id: string) => void;
    };

function People({ picker }: { picker: PeoplePicker }) {
  if (picker.kind === "me") {
    return picker.person ? (
      <span className="barra-vista__io">
        <Avatar
          name={picker.person.name}
          color={picker.person.color}
          initials={picker.person.initials}
          size="pila"
        />
      </span>
    ) : (
      // Still loading: the same room, so nothing moves when the face arrives.
      <span
        className="barra-vista__io barra-vista__io--attesa"
        aria-hidden="true"
      />
    );
  }
  const { people, chosen, compact, onToggle, onCheck } = picker;
  const all = chosen.length === 0;
  if (compact) {
    return (
      <Menu
        type="checkbox"
        icon="arrow-down"
        label={all ? it.whoISee : t(it.whoISeeCount, { n: chosen.length })}
        menuLabel={it.peopleLabel}
        onSelect={onCheck}
        items={people.map((person) => ({
          key: person.id,
          label: person.name,
          checked: all || chosen.includes(person.id),
          leading: (
            <Avatar
              name={person.name}
              color={person.color}
              initials={person.initials}
              size="pila"
              nameShown
            />
          ),
        }))}
        data-testid="chi-vedo"
      />
    );
  }
  return (
    <div
      role="group"
      aria-label={it.peopleLabel}
      className={cx(
        "filtro-persone barra-vista__volti",
        all && "filtro-persone--tutti",
      )}
    >
      {people.map((person) => (
        <button
          key={person.id}
          type="button"
          className={cx(
            "scelta-persone__pallino",
            memberColorClass(person.color),
          )}
          aria-pressed={chosen.includes(person.id)}
          aria-label={person.name}
          data-initials={person.initials}
          onClick={() => onToggle(person.id)}
        />
      ))}
    </div>
  );
}

/**
 * The bar of the view (§2): arrows, «Oggi», the period, the actions, the
 * people and Giorno · Settimana · Mese. One line from 60rem of content.
 */
export function ViewBar({
  title,
  headingRef,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
  onToday,
  send,
  picker,
  switcher,
  current,
  onCurrent,
}: {
  title: string;
  headingRef: Ref<HTMLHeadingElement>;
  previousLabel: string;
  nextLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  /** «Manda la settimana»: only in Settimana */
  send?: { icon: boolean; onClick: () => void };
  picker: PeoplePicker;
  switcher: ReadonlyArray<SectionSwitcherItem>;
  current: string;
  onCurrent?: () => void;
}): ReactNode {
  const turns = hasAppRoute(TURNS_HREF);
  const icons = send?.icon === true;
  return (
    <div className="barra-vista">
      <div className="barra-vista__periodo">
        <IconButton
          icon="chevron-left"
          aria-label={previousLabel}
          className="btn-icona--nudo"
          onClick={onPrevious}
          data-testid="periodo-precedente"
        />
        <IconButton
          icon="chevron-right"
          aria-label={nextLabel}
          className="btn-icona--nudo"
          onClick={onNext}
          data-testid="periodo-successivo"
        />
        <Button variant="quieto" small onClick={onToday}>
          {it.today}
        </Button>
        <h1
          className="barra-vista__titolo"
          tabIndex={-1}
          ref={headingRef}
          data-testid="intervallo"
        >
          {title}
        </h1>
      </div>
      <div className="barra-vista__azioni">
        {send ? (
          <Button
            variant="quieto"
            small
            icon={send.icon ? "share" : undefined}
            aria-haspopup="dialog"
            onClick={send.onClick}
            data-testid="manda-settimana"
          >
            {weekIt.sendWeek}
          </Button>
        ) : null}
        {turns ? (
          <Button
            variant="quieto"
            small
            icon={icons ? "car" : undefined}
            href={TURNS_HREF}
          >
            {it.turns}
          </Button>
        ) : null}
        <People picker={picker} />
      </div>
      <div className="barra-vista__viste">
        <SectionSwitcher
          aria-label={weekIt.viewLabel}
          items={switcher}
          current={current}
          onCurrentClick={onCurrent}
          className="selettore--vista"
        />
      </div>
    </div>
  );
}
