"use client";

import Link from "next/link";
import { Fragment } from "react";
import { NowLine } from "@/components/calendario/NowLine";
import { it as weekIt } from "@/components/settimana/messages/it";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { AvatarStack } from "@/components/ui/AvatarStack/AvatarStack";
import { cx } from "@/components/ui/cx";
import { Tag } from "@/components/ui/Tag/Tag";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { formatTime } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";
import {
  GRID_HOURS,
  nowHours,
  type DayEntry,
  type DayModel,
  type DayPiece,
} from "./model";

const HOURS = Array.from(
  { length: GRID_HOURS },
  (_, index) => `${8 + index}:00`,
);

/** Distance from the line of «adesso», in hours, under which its pill covers a label */
const COVERED_HOURS = 0.4;

function PieceView({
  piece,
  grouped = false,
}: {
  piece: DayPiece;
  /** The piece is inside a contour «Alla stessa ora» */
  grouped?: boolean;
}) {
  const { block } = piece;
  // An event link is named by its own lines, then what they leave out (axe:
  // the name holds the visible text, so no aria-label). The trip pill has a
  // label of its own; a block that is not a link is read from hidden text.
  const byContent = block.href !== null && block.kind === "event";
  const decorative = byContent ? undefined : true;
  const classes = cx(
    "blocco-orario",
    "blocco-orario--giorno",
    block.colorClass,
    piece.classes,
    block.kind === "busy" && "blocco-orario--occupato",
    block.kind === "insieme" && "blocco-orario--insieme",
    block.kind === "viaggio" && "blocco-orario--viaggio",
    block.cutTop && "blocco-orario--tagliato",
    block.cutBottom && "blocco-orario--tagliato-basso",
    piece.above && "blocco-orario--sopra",
    piece.low && "blocco-orario--tocco",
    piece.overBlock && "blocco-orario--sopra-blocco",
    piece.underTrip === 1 && "blocco-orario--sotto-viaggio",
    piece.underTrip === 2 && "blocco-orario--sotto-viaggio-15",
  );
  const lines = (
    <>
      <span className="blocco-orario__titolo" aria-hidden={decorative}>
        {block.title}
      </span>{" "}
      {block.second ? (
        <>
          <span
            className={cx(
              "blocco-orario__ora",
              block.phrase && "blocco-orario__ora--frase",
            )}
            aria-hidden={decorative}
          >
            {block.interval ? (
              <>
                <span className="blocco-orario__intervallo">
                  {block.interval}
                </span>{" "}
                {block.second.slice(block.interval.length).trim()}
              </>
            ) : (
              block.second
            )}
          </span>{" "}
        </>
      ) : null}
      {block.third ? (
        <>
          <span className="blocco-orario__viaggio" aria-hidden={decorative}>
            {block.third}
          </span>{" "}
        </>
      ) : null}
    </>
  );
  const content = (
    <>
      {/* The lines of a block that is not a pill sit in one box: those that do
          not fit in the height go whole (#762). */}
      {block.kind === "viaggio" ? (
        lines
      ) : (
        <span className="blocco-orario__righe">{lines}</span>
      )}
      {block.dots.length > 0 ? (
        <AvatarStack size="blocco" people={block.dots} />
      ) : null}
      {byContent && (block.extra || grouped) ? (
        <>
          {" "}
          <VisuallyHidden>
            {[block.extra, grouped ? it.sameTimeName : ""]
              .filter(Boolean)
              .join(", ")}
          </VisuallyHidden>
        </>
      ) : null}
    </>
  );

  // «Occupato» of somebody else and «Liberi insieme»: not a link, not a stop
  // of the Tab key. The text is read once, by the piece that is the main one.
  if (block.href === null) {
    return (
      <div
        className={classes}
        data-contiguo={piece.touching ? "" : undefined}
        data-in-attesa={block.pendingId}
      >
        {content}
        {piece.primary ? <VisuallyHidden>{block.name}</VisuallyHidden> : null}
      </div>
    );
  }
  return (
    <Link
      href={block.href}
      className={classes}
      data-contiguo={piece.touching ? "" : undefined}
      aria-label={
        byContent
          ? undefined
          : grouped
            ? `${block.name}, ${it.sameTimeName}`
            : block.name
      }
      aria-hidden={piece.primary ? undefined : true}
      tabIndex={piece.primary ? undefined : -1}
    >
      {content}
    </Link>
  );
}

function EntryView({ entry }: { entry: DayEntry }) {
  if (entry.kind === "piece") {
    return (
      <li>
        <PieceView piece={entry.piece} />
      </li>
    );
  }
  return (
    <li>
      <div role="group" aria-label={entry.label}>
        <div
          className={cx("sovrapposti", "sovrapposti--giorno", entry.classes)}
          aria-hidden="true"
        >
          <Tag variant="allerta" className="sovrapposti__etichetta">
            {weekIt.sameTime}
          </Tag>
        </div>
        {entry.pieces.map((piece) => (
          <PieceView key={piece.key} piece={piece} grouped />
        ))}
      </div>
    </li>
  );
}

/**
 * The grid 8:00-23:00: one column, or one for each person with their heads
 * (hidden from screen readers, the blocks say whose they are). The blocks are
 * a list in order of time; the yellow line of «adesso» sits at its place in
 * the list. The area that scrolls is the page's (`.vista-giorno`).
 */
export function DayGrid({
  model,
  dayKey,
  nowMs,
  isToday,
}: {
  model: DayModel;
  dayKey: string;
  nowMs: number;
  isToday: boolean;
}) {
  const count = model.view === "colonne" ? model.columns.length : 1;
  const hours = isToday ? nowHours(nowMs, dayKey) : null;
  const nowQuarter = hours === null ? null : hours * 4;
  const lineIndex =
    nowQuarter === null
      ? -1
      : model.entries.findIndex((entry) => entry.from > nowQuarter);
  const line =
    hours !== null ? (
      <li>
        <VisuallyHidden>
          {t(it.nowName, { time: formatTime(nowMs) })}
        </VisuallyHidden>
        <span aria-hidden="true">
          <NowLine
            variant="giorno"
            hours={hours}
            label={t(it.nowName, { time: formatTime(nowMs) })}
            time={formatTime(nowMs)}
          />
        </span>
      </li>
    ) : null;

  return (
    <div
      className={cx(
        "giorno-persone",
        "giorno-persone--giorno",
        `persone-${count}`,
      )}
    >
      {model.view === "colonne" ? (
        <div className="giorno-persone__testa" aria-hidden="true">
          <span />
          {model.columns.map((column) => (
            <div
              key={column.person.id}
              className={cx(
                "giorno-persone__persona",
                count > 2 && "giorno-persone__persona--impilata",
              )}
              data-testid="testa-colonna"
            >
              <Avatar
                name={column.person.name}
                color={column.person.color}
                initials={column.person.initials}
                nameShown
              />
              <span className="giorno-persone__nome">{column.label}</span>
            </div>
          ))}
        </div>
      ) : null}
      <div className="giorno-persone__corpo">
        <div className="colonna-ore" aria-hidden="true">
          {HOURS.map((hour, index) => (
            <span key={hour} className="colonna-ore__ora">
              {/* The pill of «adesso» covers the label next to it: it goes. */}
              {hours !== null && Math.abs(hours - index) < COVERED_HOURS
                ? ""
                : hour}
            </span>
          ))}
        </div>
        <div className="area-orari ore-15">
          {model.view === "colonne"
            ? model.columns
                .slice(1)
                .map((column, index) => (
                  <span
                    key={column.person.id}
                    className={`area-orari__corsia sep-${index + 2}`}
                    aria-hidden="true"
                  />
                ))
            : null}
          <ol>
            {model.entries.map((entry, index) => (
              <Fragment key={entry.key}>
                {lineIndex === index ? line : null}
                <EntryView entry={entry} />
              </Fragment>
            ))}
            {lineIndex === -1 ? line : null}
          </ol>
        </div>
      </div>
    </div>
  );
}
