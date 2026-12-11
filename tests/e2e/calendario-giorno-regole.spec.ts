import { expect, test } from "@playwright/test";
import {
  markTouching,
  type DayBlock,
  type DayPiece,
} from "../../src/components/calendario-giorno/model";

// Giorno (#538): which low blocks touch another one (they keep the area of the
// block; the isolated ones need the wider area of #748). Pure rules, no browser.

function piece(
  key: string,
  from: number,
  to: number,
  place: {
    column?: number;
    span?: number;
    part?: { n: number; p: number };
  } = {},
): DayPiece {
  return {
    key,
    block: { key, from, to } as unknown as DayBlock,
    classes: "",
    primary: true,
    above: false,
    column: place.column ?? 0,
    span: place.span ?? 1,
    part: place.part ?? { n: 1, p: 1 },
    touching: false,
    low: false,
    overBlock: false,
    underTrip: 0,
  };
}

test.describe("markTouching", () => {
  test("two half-hour events at the same time, side by side in «insieme»: not contiguous", () => {
    // 10:00-10:30 twice; in the insieme view both are in column 0, in the
    // parts 1 and 2 of 2.
    const left = piece("a", 8, 10, { part: { n: 2, p: 1 } });
    const right = piece("b", 8, 10, { part: { n: 2, p: 2 } });
    markTouching([left, right]);
    expect(left.touching).toBe(false);
    expect(right.touching).toBe(false);
  });

  test("a half-hour event right under another one in the same column: contiguous", () => {
    const top = piece("a", 8, 10);
    const bottom = piece("b", 10, 12);
    markTouching([top, bottom]);
    expect(top.touching).toBe(true);
    expect(bottom.touching).toBe(true);
  });

  test("a low block alone, or far from the others, is not contiguous", () => {
    const alone = piece("a", 8, 10);
    const far = piece("b", 20, 22);
    markTouching([alone, far]);
    expect(alone.touching).toBe(false);
    expect(far.touching).toBe(false);
  });

  test("another column does not count; a block over several columns does", () => {
    const mine = piece("a", 8, 10, { column: 0 });
    const next = piece("b", 10, 12, { column: 1 });
    markTouching([mine, next]);
    expect(mine.touching).toBe(false);
    const across = piece("c", 10, 12, { column: 0, span: 2 });
    markTouching([mine, across]);
    expect(mine.touching).toBe(true);
  });

  test("a block of 44 px or more is never marked", () => {
    const tall = piece("a", 8, 12);
    const under = piece("b", 12, 14);
    markTouching([tall, under]);
    expect(tall.touching).toBe(false);
    expect(under.touching).toBe(true);
  });
});
