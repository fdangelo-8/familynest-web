import type { ReactNode } from "react";
import { cx } from "../cx";

/**
 * The fixed foot of a page, not of a sheet (`.piede-pagina`, A9 #542). With
 * `two`, a secondary and a full button (1:2). The page is a flex column, so the
 * foot stays at the bottom of the window also with little content.
 */
export function PageFooter({
  children,
  two,
}: {
  children: ReactNode;
  two?: boolean;
}) {
  return (
    <div
      className={cx("piede-pagina", two && "piede-pagina--due")}
      data-testid="piede-pagina"
    >
      {children}
    </div>
  );
}
