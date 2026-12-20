import { expect, test } from "@playwright/test";
import {
  CALENDAR_CHILD_TTL_MS,
  CALENDAR_HREF,
  dropCalendarChild,
  openCalendarForChild,
  setCalendarChild,
  takeCalendarChild,
} from "../../src/lib/calendar-child-filter";

// Hand-off of the child to the calendar (#860, RC-1 of A14 #547): pure
// functions, no browser, no database.

test.beforeEach(() => dropCalendarChild());

test("the id is read once and then the module is empty", () => {
  setCalendarChild("child-1");
  expect(takeCalendarChild()).toBe("child-1");
  expect(takeCalendarChild()).toBeNull();
});

test("nothing is left when nobody asked", () => {
  expect(takeCalendarChild()).toBeNull();
  setCalendarChild("");
  expect(takeCalendarChild()).toBeNull();
});

test("a later choice replaces the earlier one", () => {
  setCalendarChild("child-1");
  setCalendarChild("child-2");
  expect(takeCalendarChild()).toBe("child-2");
});

test("an id nobody read is forgotten after the time limit", () => {
  setCalendarChild("child-1", 1_000);
  expect(takeCalendarChild(1_000 + CALENDAR_CHILD_TTL_MS + 1)).toBeNull();
  setCalendarChild("child-1", 1_000);
  expect(takeCalendarChild(1_000 + CALENDAR_CHILD_TTL_MS)).toBe("child-1");
});

test("dropping throws the id away", () => {
  setCalendarChild("child-1");
  dropCalendarChild();
  expect(takeCalendarChild()).toBeNull();
});

test("the calendar opens at a plain address: the id is not in it", () => {
  const pushed: string[] = [];
  openCalendarForChild({ push: (href) => pushed.push(href) }, "child-1");
  expect(pushed).toEqual([CALENDAR_HREF]);
  expect(pushed[0]).toBe("/calendario");
  expect(pushed[0]).not.toContain("child-1");
  expect(takeCalendarChild()).toBe("child-1");
});
