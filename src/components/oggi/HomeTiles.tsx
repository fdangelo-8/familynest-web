import Link from "next/link";
import { AvatarStack } from "@/components/ui/AvatarStack/AvatarStack";
import { Checkbox } from "@/components/ui/Checkbox/Checkbox";
import { Icon } from "@/components/ui/Icon/Icon";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";
import {
  countText,
  markKey,
  moreText,
  type ShownRow,
  type TileModel,
  type TileRow,
  type TileView,
} from "./tiles";
import type { TileSize } from "./read";

/**
 * The boxes of the house of Oggi (#534 §5, A1b). Presentational: the page
 * passes the views and the callback of the round box. Classes of the block
 * «A1b · OGGI» of `components.css`.
 */

/**
 * The text of a row is the link. Its box is as high as the text: the 44 px
 * area is asked of the designer for `.riquadro-casa__testo` (shared request).
 */
function RowText({ row }: { row: ShownRow }) {
  return (
    <Link href={row.href} className="riquadro-casa__testo">
      <span className="riquadro-casa__riga-titolo">{row.title}</span>
      {row.info ? (
        <span className="riquadro-casa__riga-info">{row.info}</span>
      ) : null}
    </Link>
  );
}

function Row({
  row,
  tile,
  onCheck,
}: {
  row: ShownRow;
  tile: TileModel;
  onCheck: (tile: TileModel, row: TileRow) => void;
}) {
  const label =
    tile.key === "my_things"
      ? t(it.checkTodo, { title: row.title })
      : t(it.checkShopping, { name: row.title });
  return (
    <li
      className={row.barred ? "riquadro-casa__riga--fatta" : undefined}
      data-row={markKey(tile.key, row.id)}
    >
      {tile.checkable ? (
        <Checkbox
          variant="round"
          checked={row.barred}
          onChange={() => onCheck(tile, row)}
          aria-label={label}
        />
      ) : row.date ? (
        <span className="riga-lista__data">
          <span className="riga-lista__data-giorno">{row.date.weekday}</span>
          <span className="riga-lista__data-numero">{row.date.day}</span>
        </span>
      ) : null}
      <RowText row={row} />
      {row.people.length > 0 ? <AvatarStack people={row.people} /> : null}
      {tile.checkable ? null : (
        <Icon name="chevron-right" className="riga-lista__freccia" />
      )}
    </li>
  );
}

/** One box, extended or «solo il conto». */
export function HomeTile({
  view,
  size,
  onCheck,
}: {
  view: TileView;
  size: TileSize;
  onCheck: (tile: TileModel, row: TileRow) => void;
}) {
  const { tile } = view;
  const titleId = `oggi-riquadro-${tile.key}`;

  if (size === "count_only") {
    return (
      <section
        className="riquadro-casa riquadro-casa--solo-conto"
        aria-labelledby={titleId}
        data-tile={tile.key}
      >
        <Link href={tile.href}>
          <span className="riquadro-casa__titolo" id={titleId}>
            {t(it.tileCountOnly, { title: tile.title, count: view.count })}
          </span>
          <Icon name="chevron-right" className="riga-lista__freccia" />
        </Link>
      </section>
    );
  }

  return (
    <section
      className="riquadro-casa"
      aria-labelledby={titleId}
      data-tile={tile.key}
    >
      <div className="riquadro-casa__testa">
        <h2 className="riquadro-casa__titolo" id={titleId}>
          {tile.title}{" "}
          <span className="riquadro-casa__conto">
            {countText(tile.key, view.count)}
          </span>
        </h2>
        <Link
          href={tile.addHref}
          className="riquadro-casa__aggiungi"
          aria-label={tile.addLabel}
        >
          <Icon name="plus" size="l" />
        </Link>
      </div>
      <ul className="riquadro-casa__righe">
        {view.shown.map((row) => (
          <Row key={row.id} row={row} tile={tile} onCheck={onCheck} />
        ))}
      </ul>
      {view.more > 0 ? (
        <Link href={tile.href} className="riquadro-casa__altre">
          {moreText(view.more)}
        </Link>
      ) : null}
    </section>
  );
}
