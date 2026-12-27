import { Avatar } from "@/components/ui/Avatar/Avatar";
import { List, ListRow } from "@/components/ui/List/List";
import { memberInitials } from "@/lib/member-initials";
import { it } from "./messages/it";
import { buildOccasions, childLine, type WishlistChild } from "./model";

/** Initials of the children, unique among them (order of the Nest). */
export function initialsOf(
  children: readonly WishlistChild[],
): Map<string, string> {
  return memberInitials(
    children.map((child, index) => ({
      id: child.id,
      householdId: "nest",
      name: child.name,
      createdAt: new Date(1_700_000_000_000 + index * 1000).toISOString(),
    })),
  );
}

/**
 * The children (a row each, to the list of the child) and «Le prossime
 * occasioni» (Christmas and the next birthdays, standing still): the whole
 * page on the phone, the left column on a computer, where the row of the
 * chosen child is the current one.
 */
export function ChildrenColumn({
  people,
  today,
  computer,
  selectedId,
  currentKind = "page",
}: {
  people: readonly WishlistChild[];
  /** Today in Rome, `YYYY-MM-DD` */
  today: string;
  computer: boolean;
  selectedId?: string;
  /**
   * `aria-current` of the chosen row: `"page"` where the row leads to the open
   * address (`/figli/<id>/lista-desideri`), `"true"` on `/liste-desideri`
   * (chosen, but not the open page, #1016).
   */
  currentKind?: "page" | "true";
}) {
  const initials = initialsOf(people);
  const occasions = buildOccasions(people, today);
  return (
    <>
      <List
        flush
        className={
          computer
            ? "liste-desideri__figli liste-desideri__figli--colonna"
            : "liste-desideri__figli"
        }
      >
        {people.map((child) => (
          <ListRow
            key={child.id}
            href={`/figli/${child.id}/lista-desideri`}
            avatar={{
              name: child.name,
              color: child.color,
              initials: initials.get(child.id),
            }}
            title={child.name}
            text={childLine(child, computer)}
            arrow={!computer}
            current={child.id === selectedId ? currentKind : false}
          />
        ))}
      </List>
      <section className="liste-desideri__gruppo">
        <h2 className="liste-desideri__sezione">{it.occasions}</h2>
        <List flush>
          {occasions.map((occasion) => (
            <ListRow
              key={occasion.key}
              date={{ weekday: occasion.weekday, day: occasion.day }}
              title={occasion.title}
              text={occasion.line}
              trailing={
                occasion.child ? (
                  <Avatar
                    name={occasion.child.name}
                    color={occasion.child.color}
                    size="pila"
                    nameShown
                  />
                ) : undefined
              }
            />
          ))}
        </List>
        <p className="liste-desideri__nota">{it.occasionsNote}</p>
      </section>
    </>
  );
}
