import type { Locator } from "@playwright/test";

/**
 * The touch area of a control, as the browser really sees it: a square of
 * 44 px (`--size-tocco`) centred on the control, tried at its four corners
 * (one pixel inside) and at its centre with `elementFromPoint`. A control that
 * widens its area with a `::before` passes; one that only looks big does not
 * (LEZIONI, «area di tocco»). Returns the points that do not reach the control.
 */
export async function pointsOutsideTouchArea(
  target: Locator,
): Promise<string[]> {
  return target.evaluate((node) => {
    node.scrollIntoView({ block: "center", inline: "center" });
    const box = node.getBoundingClientRect();
    const centreX = box.left + box.width / 2;
    const centreY = box.top + box.height / 2;
    const reach = 22 - 1;
    const points: [string, number, number][] = [
      ["centro", 0, 0],
      ["alto a sinistra", -reach, -reach],
      ["alto a destra", reach, -reach],
      ["basso a sinistra", -reach, reach],
      ["basso a destra", reach, reach],
    ];
    return points
      .filter(([, dx, dy]) => {
        const hit = document.elementFromPoint(centreX + dx, centreY + dy);
        return !(hit && node.contains(hit));
      })
      .map(([name]) => name);
  });
}
