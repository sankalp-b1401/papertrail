import { afterEach, describe, expect, test, vi } from "vitest";
import { getToday } from "../lib/business-date";
import { addWorkingDays, dueDateFor, flagFor } from "../lib/calendar";
import { formatDate, formatLongDate } from "../lib/labels";
import { allowedMoves } from "../lib/moves";

describe("due dates", () => {
  test.each([
    ["Friday to Tuesday", "2027-01-08", 2, "2027-01-12"],
    ["Friday to Monday", "2027-01-08", 1, "2027-01-11"],
    ["from a Saturday", "2027-01-02", 1, "2027-01-04"],
    ["from a Sunday", "2027-01-03", 1, "2027-01-04"],
    ["across the new year, counting 1 January", "2026-12-31", 1, "2027-01-01"],
    ["across a leap day", "2028-02-28", 2, "2028-03-01"],
  ])("%s", (_name, from, days, expected) => {
    expect(addWorkingDays(from, days)).toBe(expected);
  });

  test.each([
    ["POLICE_CERT", "2027-01-18"],
    ["APOSTILLE", "2027-01-13"],
    ["FINGERPRINT", "2027-01-07"],
  ] as const)("%s received on Monday 4 January", (service, expected) => {
    expect(dueDateFor("2027-01-04", service)).toBe(expected);
  });
});

describe("flags on Monday 11 January 2027", () => {
  const today = "2027-01-11";
  test.each([
    ["the working day before", "2027-01-08", "LATE"],
    ["due today", "2027-01-11", "AT_RISK"],
    ["second working day", "2027-01-13", "AT_RISK"],
    ["third working day", "2027-01-14", "ON_TRACK"],
  ])("%s", (_name, dueDate, expected) => {
    expect(flagFor("SUBMITTED", dueDate, today)).toBe(expected);
    // A hold does not stop the clock.
    expect(flagFor("ON_HOLD", dueDate, today)).toBe(expected);
    expect(flagFor("DELIVERED", dueDate, today)).toBe("DELIVERED");
  });

  test("on a Friday the at-risk window ends on Tuesday", () => {
    expect(flagFor("ISSUED", "2027-01-12", "2027-01-08")).toBe("AT_RISK");
    expect(flagFor("ISSUED", "2027-01-13", "2027-01-08")).toBe("ON_TRACK");
  });
});

describe("the business date", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("defaults to 11 January 2027 and can be changed with TODAY", () => {
    vi.stubEnv("TODAY", undefined);
    expect(getToday()).toBe("2027-01-11");
    vi.stubEnv("TODAY", "2027-02-01");
    expect(getToday()).toBe("2027-02-01");
  });

  test.each(["", "2027-02-30", "11/01/2027"])("rejects %j", (value) => {
    vi.stubEnv("TODAY", value);
    expect(() => getToday()).toThrow("TODAY");
  });
});

test("dates are written the way the interface shows them", () => {
  expect(formatDate("2027-01-07")).toBe("07 Jan 2027");
  expect(formatDate("2027-09-30")).toBe("30 Sep 2027");
  expect(formatLongDate("2027-01-07")).toBe("7 January 2027");
});

test.each([
  ["RECEIVED", null, ["advance DOCS_CHECKED", "hold ON_HOLD", "reject REJECTED"]],
  ["DOCS_CHECKED", null, ["advance SUBMITTED", "hold ON_HOLD", "reject REJECTED"]],
  ["SUBMITTED", null, ["advance ISSUED", "hold ON_HOLD", "reject REJECTED"]],
  ["ISSUED", null, ["advance DELIVERED", "hold ON_HOLD", "reject REJECTED"]],
  ["ON_HOLD", "DOCS_CHECKED", ["resume DOCS_CHECKED", "reject REJECTED"]],
  ["ON_HOLD", null, []],
  ["ON_HOLD", "DELIVERED", []],
  ["ON_HOLD", "ON_HOLD", []],
  ["ON_HOLD", "LOST", []],
  ["DELIVERED", null, []],
  ["REJECTED", "RECEIVED", []],
  ["LOST", null, []],
] as const)("moves from %s (held from %s)", (stage, heldFrom, expected) => {
  expect(
    allowedMoves(stage, heldFrom, false).map((move) => `${move.action} ${move.toStage}`),
  ).toEqual(expected);
});
