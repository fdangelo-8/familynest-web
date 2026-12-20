import { Avatar, type MemberColor } from "../Avatar/Avatar";
import { cx } from "../cx";

export type HouseArchPerson = {
  /** First letter of the name is the initial; the avatar is decorative */
  name: string;
  color: MemberColor;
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
  className?: string;
  "data-testid"?: string;
};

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
  className,
  "data-testid": testId,
}: HouseArchProps) {
  return (
    <div
      className={cx("tetto-casa", className)}
      aria-hidden="true"
      data-testid={testId}
    >
      <svg className="tetto-casa__arco" viewBox="0 0 242 195" focusable="false">
        <path d="M4 191 V121 A117 117 0 0 1 238 121 V191" />
      </svg>
      <div className="tetto-casa__posti">
        {people.map((person, index) => (
          <Avatar
            key={`${person.name}-${index}`}
            name={person.name}
            color={person.color}
            nameShown
            className="tetto-casa__persona"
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
    </div>
  );
}
