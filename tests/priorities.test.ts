import { describe, expect, test } from "vitest";
import { toListItem } from "../lib/order-list";
import { deadlineOf, priorityOf, sortByPriority } from "../lib/priorities";
import sample from "../orders.json";

const TODAY = "2027-01-11";
type Order = Parameters<typeof sortByPriority>[0][number];

function order(reference: string, change: Partial<Order> = {}): Order {
  return { reference, stage: "RECEIVED", flag: "ON_TRACK", receivedOn: "2027-01-05", dueDate: "2027-01-20", neededBy: null, ...change };
}

function ranked(orders: Order[], today = TODAY) {
  return sortByPriority(orders, today).map(({ reference }) => reference);
}

test("the 12 sample orders are arranged as agreed", () => {
  const orders = sample.map((row) => toListItem({ id: row.reference, version: 0, holdReasonType: null, ...row }, TODAY));
  expect(ranked(orders)).toEqual([
    "PT-1002", // due today
    "PT-1001", "PT-1010", "PT-1012", // late
    "PT-1003", "PT-1007", "PT-1008", // 12 January, two of them because the customer needs it
    "PT-1011", // due on the 22nd, but needed by the 14th
    "PT-1006",
    "PT-1009", "PT-1004", // on hold
    "PT-1005", // delivered
  ]);
});

describe("the deadline", () => {
  test.each([
    ["the due date when the customer gave none", null, "2027-01-20"],
    ["the customer's date when it is earlier", "2027-01-14", "2027-01-14"],
    ["the due date when the customer can wait longer", "2027-01-29", "2027-01-20"],
  ])("is %s", (_name, neededBy, expected) => {
    expect(deadlineOf(order("A", { neededBy }))).toBe(expected);
  });
});

describe("the arrangement", () => {
  test("puts today before late, and the most overdue first among the late", () => {
    expect(ranked([
      order("SOON", { dueDate: "2027-01-12" }),
      order("LATE", { dueDate: "2027-01-08" }),
      order("LATEST", { dueDate: "2026-12-30" }),
      order("TODAY", { dueDate: TODAY }),
    ])).toEqual(["TODAY", "LATEST", "LATE", "SOON"]);
  });

  test("treats an order needed today as due today, even if its own due date is later", () => {
    expect(ranked([
      order("LATE", { dueDate: "2027-01-08" }),
      order("NEEDED", { neededBy: TODAY }),
    ])).toEqual(["NEEDED", "LATE"]);
  });

  test("breaks a tie by the date received, then by reference", () => {
    expect(ranked([
      order("C"),
      order("B"),
      order("A", { receivedOn: "2027-01-06" }),
      order("D", { receivedOn: "2027-01-04" }),
    ])).toEqual(["D", "B", "C", "A"]);
  });

  test("keeps on-hold orders below ready ones and above delivered ones, however late", () => {
    const urgent = { dueDate: "2026-12-01" };
    expect(ranked([
      order("DONE", { ...urgent, stage: "DELIVERED" }),
      order("HELD", { ...urgent, stage: "ON_HOLD" }),
      order("READY", { dueDate: "2027-03-01" }),
    ])).toEqual(["READY", "HELD", "DONE"]);
  });

  test("lists on-hold orders by the earliest deadline, with no exception for today", () => {
    expect(ranked([
      order("TODAY", { dueDate: TODAY, stage: "ON_HOLD" }),
      order("LATE", { dueDate: "2027-01-08", stage: "ON_HOLD" }),
    ])).toEqual(["LATE", "TODAY"]);
  });

  test("follows the date: an order due today yesterday is simply late", () => {
    const orders = [order("A", { dueDate: "2027-01-11" }), order("B", { dueDate: "2027-01-12" })];
    expect(ranked(orders, "2027-01-11")).toEqual(["A", "B"]);
    expect(ranked(orders, "2027-01-12")).toEqual(["B", "A"]);
  });
});

test("of 40 open orders, the first 10 are the most urgent ones that can be worked on", () => {
  const day = (offset: number) => new Date(Date.UTC(2027, 0, 11 + offset)).toISOString().slice(0, 10);
  // Two orders for each deadline from 5 days late to 14 days ahead. Every fifth order is on hold.
  const orders = Array.from({ length: 40 }, (_, index) =>
    order(`PT-${2000 + index}`, {
      dueDate: day((index % 20) - 5),
      receivedOn: day(index < 20 ? -20 : -21),
      stage: index % 5 === 4 ? "ON_HOLD" : "SUBMITTED",
    }),
  );
  const expected = [
    "PT-2025", "PT-2005", // today
    "PT-2020", "PT-2000", "PT-2021", "PT-2001", "PT-2022", "PT-2002", "PT-2023", "PT-2003", // late
  ];
  expect(ranked(orders).slice(0, 10)).toEqual(expected);
  // The order they arrive in makes no difference.
  expect(ranked([...orders].reverse())).toEqual(ranked(orders));
  expect(sortByPriority(orders, TODAY).slice(32).every((item) => priorityOf(item, TODAY) === "ON_HOLD")).toBe(true);
});
