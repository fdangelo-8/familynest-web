import { Avatar, type MemberColor } from "../Avatar/Avatar";
import { cx } from "../cx";

export type HouseArchPerson = {
  /** First letter of the name is the initial; the avatar is decorative */
  name: string;
  color: MemberColor;
  /** An adult without an account: dashed outline (A21 #554 §8.2) */
  pending?: boolean;
  /** Only with `size="pronto"`: adults first, then children and pets */
  kind?: "adult" | "child" | "pet";
};

export type HouseArchProps = {
  /** People under the roof, in order (first screens of the invitation: whoever invites) */
  people?: ReadonlyArray<HouseArchPerson>;
  /** Empty places after the people (dashed circle). Default 1 */
  emptySeats?: number;
  /**
   * The empty places breathe (opacity only, `--durata-respiro`); still with
   * `prefers-reduced-motion`. Default true; false for «whoever invited is
   * gone» and for loading.
   */
  breathing?: boolean;
  /**
   * `invito` (default, A22), `pronto` (the larger arch with everyone, in rows)
   * or `attesa` (the small arch of the waiting screen, no places).
   */
  size?: "invito" | "pronto" | "attesa";
  /**
   * `attesa`: the arch draws itself and erases, endlessly. `pronto`: it draws
   * once, then the people come in one by one. `none` (default): still. With
   * reduced motion everything is still.
   */
  motion?: "none" | "attesa" | "pronto";
  className?: string;
  "data-testid"?: string;
};

const ARCHES = {
  invito: {
    viewBox: "0 0 242 195",
    path: "M4 191 V121 A117 117 0 0 1 238 121 V191",
  },
  pronto: {
    viewBox: "0 0 242 195",
    path: "M4 191 V121 A117 117 0 0 1 238 121 V191",
  },
  attesa: {
    viewBox: "0 0 126 100",
    path: "M4 96 V63 A59 59 0 0 1 122 63 V96",
  },
} as const;

/** Rows of the compact form: 3, 4, 3 (at most ten members). */
const COMPACT_ROWS = [3, 4, 3];

type Seat = HouseArchPerson & { order: number };

/**
 * The rows of «Pronto»: adults on the first row and children and pets on the
 * second one; with three adults or more, or five children and pets or more,
 * everyone is small, in rows of 3, 4 and 3 (A21 #554 §8.3).
 */
function rowsOf(people: ReadonlyArray<HouseArchPerson>): {
  compact: boolean;
  rows: { small: boolean; seats: Seat[] }[];
} {
  const adults = people.filter((p) => (p.kind ?? "adult") === "adult");
  const others = people.filter((p) => (p.kind ?? "adult") !== "adult");
  const seats: Seat[] = [...adults, ...others].map((p, i) => ({
    ...p,
    order: i + 1,
  }));
  if (adults.length <= 2 && others.length <= 4) {
    return {
      compact: false,
      rows: [
        { small: false, seats: seats.slice(0, adults.length) },
        { small: true, seats: seats.slice(adults.length) },
      ].filter((row) => row.seats.length > 0),
    };
  }
  const rows: { small: boolean; seats: Seat[] }[] = [];
  let from = 0;
  for (const length of COMPACT_ROWS) {
    const slice = seats.slice(from, from + length);
    if (slice.length > 0) rows.push({ small: true, seats: slice });
    from += length;
  }
  return { compact: true, rows };
}

function Sticker({ person, small }: { person: Seat; small?: boolean }) {
  return (
    <span className="tetto-casa__adesivo" data-ordine={person.order}>
      <Avatar
        name={person.name}
        color={person.color}
        nameShown
        className={cx(
          "tetto-casa__persona",
          small && "tetto-casa__persona--piccola",
          person.pending && "tetto-casa__persona--attesa",
        )}
      />
    </span>
  );
}

/**
 * The roof of the house (`.tetto-casa`): the arch of the brand with the
 * people of the Nest and the empty places under it. Scene of the night
 * screens of the first start (invitation, «Stiamo preparando», «Pronto»).
 * Only for dark backgrounds (`.tema-notte`); always decorative
 * (`aria-hidden`): whoever is named is named in the text.
 */
export function HouseArch({
  people = [],
  emptySeats = 1,
  breathing = true,
  size = "invito",
  motion = "none",
  className,
  "data-testid": testId,
}: HouseArchProps) {
  const arch = ARCHES[size];
  const layout = size === "pronto" ? rowsOf(people) : null;
  return (
    <div
      className={cx(
        "tetto-casa",
        size !== "invito" && `tetto-casa--${size}`,
        layout?.compact && "tetto-casa--fitta",
        motion !== "none" && `tetto-casa--moto-${motion}`,
        className,
      )}
      aria-hidden="true"
      data-testid={testId}
    >
      <svg
        className="tetto-casa__arco"
        viewBox={arch.viewBox}
        focusable="false"
      >
        <path d={arch.path} pathLength={101} />
      </svg>
      {size === "attesa" ? null : layout ? (
        <div className="tetto-casa__file">
          {layout.rows.map((row, index) => (
            <div
              key={index}
              className={cx(
                "tetto-casa__fila",
                row.small && "tetto-casa__fila--piccoli",
              )}
            >
              {row.seats.map((person) => (
                <Sticker key={person.order} person={person} small={row.small} />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="tetto-casa__posti">
          {people.map((person, index) => (
            <Sticker
              key={`${person.name}-${index}`}
              person={{ ...person, order: index + 1 }}
            />
          ))}
          {Array.from({ length: Math.max(0, emptySeats) }, (_, index) => (
            <span
              key={`vuoto-${index}`}
              className={cx(
                "tetto-casa__vuoto",
                breathing && "tetto-casa__vuoto--respira",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
