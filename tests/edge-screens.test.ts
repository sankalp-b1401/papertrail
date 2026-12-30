import { type ComponentType, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { formatEventTime, formatToday } from "../app/format";
import { OrderList } from "../app/ops/order-list";
import { OrderHistory } from "../app/ops/orders/[id]/order-history";
import { OrderPager } from "../app/ops/orders/[id]/order-pager";
import { OrderView } from "../app/ops/orders/[id]/order-view";
import { ProgressSteps } from "../app/progress-steps";
import type { OrderDetails } from "../lib/order-details";
import type { HistoryEvent } from "../lib/order-history";
import { type OrderListItem, toListItem } from "../lib/order-list";
import type { Stage } from "../lib/orders";
import orders from "../orders.json";

// The pages are rendered to HTML once, with the data below in place of requests.
// This shows what a screen says, not what happens when somebody clicks.
const screen = vi.hoisted(() => ({ list: null as unknown, order: null as unknown }));
vi.mock("../app/ops/use-saved-data", () => ({ useSavedData: () => screen.list }));
vi.mock("../app/ops/orders/[id]/use-order", () => ({ useOrder: () => screen.order }));

const TODAY = "2027-01-11";
const items = orders.map((order) => toListItem({ id: `id-${order.reference}`, version: 0, holdReasonType: null, ...order }, TODAY));

function showList(list: OrderListItem[] | null, state = {}) {
  const data = list && { today: TODAY, orders: list };
  screen.list = { data, busy: false, failed: false, refresh: () => {}, ...state };
}

function details(reference: string, change: Partial<OrderDetails> = {}): OrderDetails {
  const row = orders.find((order) => order.reference === reference);
  const item = items.find((order) => order.reference === reference);
  if (!row || !item) throw new Error(`No order ${reference}`);
  const { customerName, email, receivedOn, neededBy, stageSince, holdReason } = row;
  return { ...item, customerName, email, receivedOn, neededBy, stageSince, holdReason, holdReasonType: null, rejectReason: null, lastEventSequence: 0, ...change };
}

function showOrder(order: OrderDetails | null, state = {}) {
  screen.order = {
    order: { status: order ? 200 : 404, data: order && { order } },
    history: { status: 200, data: { events: [] } },
    inconsistent: false,
    busy: false,
    refresh: () => {},
    ...state,
  };
  return render(OrderView, { id: order?.id ?? "id-none" });
}

function render<P extends object>(component: ComponentType<P>, props: P) {
  return renderToStaticMarkup(createElement(component, props));
}

function textOf(html: string) {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

/** The text of each button, link or list entry of one kind. */
function all(html: string, tag: string) {
  return [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>(.*?)</${tag}>`, "gs"))].map((match) => textOf(match[1]));
}

beforeEach(() => showList(items));

describe("the order list when it opens", () => {
  test("shows the first 10 of 12 orders and the right number on every tab", () => {
    const html = render(OrderList, {});
    const text = textOf(html);
    expect(text).toContain("1–10 of 12 orders");
    expect([...html.matchAll(/aria-label="Open (PT-\d+)"/g)].map((match) => match[1])).toEqual([
      "PT-1001", "PT-1002", "PT-1003", "PT-1004", "PT-1005", "PT-1006", "PT-1007", "PT-1008",
      "PT-1009", "PT-1010",
    ]);
    expect(all(html, "button")).toEqual(
      expect.arrayContaining(["All 12", "Late 4", "At risk 4", "On hold 2", "Delivered 1"]),
    );
  });

  test("shows when each order came in and when the customer needs it, or a dash", () => {
    const html = render(OrderList, {});
    const cells = (label: string) =>
      [...html.matchAll(new RegExp(`<td[^>]*data-label="${label}"[^>]*>(.*?)</td>`, "gs"))].map((match) => textOf(match[1]));
    expect(cells("Submitted").slice(0, 3)).toEqual(["24 Dec 2026", "31 Dec 2026", "07 Jan 2027"]);
    expect(cells("Needed by").slice(0, 3)).toEqual(["– Not specified", "13 Jan 2027", "– Not specified"]);
  });

  test("shows a single order without a range or page buttons", () => {
    showList(items.slice(0, 1));
    const html = render(OrderList, {});
    expect(textOf(html)).toContain("1 of 1 order");
    expect(html).not.toContain('aria-label="Pages"');
  });

  test("says that the orders could not be loaded, not that there are none", () => {
    showList(null, { failed: true });
    const text = textOf(render(OrderList, {}));
    expect(text).toContain("We couldn’t load the orders.");
    expect(text).not.toMatch(/No orders match|0 orders/);
  });

  test("offers no stage menu for a delivered order", () => {
    const html = render(OrderList, {});
    expect(html).toContain("change stage for PT-1004");
    expect(html).not.toContain("change stage for PT-1005");
  });
});

describe("the arrows to other orders", () => {
  test.each([
    ["the first order", "PT-1001", [], ["PT-1002"]],
    ["an order in the middle", "PT-1008", ["PT-1007"], ["PT-1009"]],
    ["the last order", "PT-1012", ["PT-1011"], []],
  ])("on %s lead only to orders that exist", (_name, reference, previous, next) => {
    const html = render(OrderPager, { id: `id-${reference}` });
    const targets = (label: string) =>
      [...html.matchAll(new RegExp(`<a[^>]*aria-label="${label} order, #(PT-\\d+)"[^>]*>`, "g"))].map((match) => match[1]);
    expect(targets("Previous")).toEqual(previous);
    expect(targets("Next")).toEqual(next);
    expect(html.match(/aria-disabled="true"/g) ?? []).toHaveLength(2 - previous.length - next.length);
  });

  test("stay disabled while the list is loading", () => {
    showList(null, { busy: true });
    const html = render(OrderPager, { id: "id-PT-1001" });
    expect(html).not.toContain("<a");
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(2);
  });
});

describe("the order page", () => {
  const actions = (html: string) =>
    all(html, "button").filter((text) => /^(Mark as|Put on hold|Resume)/.test(text));

  test.each([
    ["PT-1003", ["Put on hold", "Mark as checked"]],
    ["PT-1002", ["Put on hold", "Mark as submitted"]],
    ["PT-1001", ["Put on hold", "Mark as issued"]],
    ["PT-1010", ["Put on hold", "Mark as delivered"]],
    ["PT-1004", ["Resume order"]],
    ["PT-1005", []],
  ])("for %s offers only the changes its stage allows", (reference, expected) => {
    expect(actions(showOrder(details(reference)))).toEqual(expected);
  });

  test("says when a held order has no reason, and still lets it resume", () => {
    const html = showOrder(details("PT-1009"));
    expect(textOf(html)).toContain("Hold reason: Reason unavailable");
    expect(actions(html)).toEqual(["Resume order"]);
  });

  test("offers no changes and shows no old details when the details and history disagree", () => {
    const html = showOrder(details("PT-1003"), { inconsistent: true });
    expect(textOf(html)).toContain("This order was updated while you were viewing it.");
    expect(actions(html)).toEqual([]);
    expect(html).not.toContain("mei.tanaka@example.com");
  });

  test("tells a missing order apart from a failed read", () => {
    expect(textOf(showOrder(null))).toContain("There’s no order at this address.");
    const failed = textOf(showOrder(null, { order: { status: 500, data: null } }));
    expect(failed).toContain("We couldn’t load this order.");
    expect(failed).not.toContain("Order not found");
  });

  test("still shows the details when only the history could not be read", () => {
    const text = textOf(showOrder(details("PT-1012"), { history: { status: 500, data: null } }));
    expect(text).toContain("Grace Mwangi");
    expect(text).toContain("We couldn’t load the history of this order.");
  });
});

describe("the progress steps", () => {
  const states = (stage: Stage, heldFrom: Stage | null) =>
    [...render(ProgressSteps, { variant: "staff", stage, heldFrom }).matchAll(/data-state="(\w+)"/g)].map((match) => match[1]);

  test.each<[string, Stage, Stage | null, string[]]>([
    ["a new order", "RECEIVED", null, ["current", "open", "open", "open", "open"]],
    ["an order held at Submitted", "ON_HOLD", "SUBMITTED", ["done", "done", "paused", "open", "open"]],
    ["an issued order", "ISSUED", null, ["done", "done", "done", "current", "open"]],
    ["a delivered order", "DELIVERED", null, ["done", "done", "done", "done", "done"]],
  ])("mark %s correctly", (_name, stage, heldFrom, expected) => {
    expect(states(stage, heldFrom)).toEqual(expected);
  });
});

describe("the history on the order page", () => {
  const event: HistoryEvent = {
    sequence: 1,
    action: "hold",
    fromStage: "RECEIVED",
    toStage: "ON_HOLD",
    actor: "Asha",
    atUtc: "2027-01-11T09:00:00.000Z",
    reason: "Waiting",
    reasonType: "INTERNAL",
  };
  const show = (events: HistoryEvent[]) =>
    render(OrderHistory, { orderId: "one", receivedOn: "2027-01-07", ranOutOn: null, events, busy: false, failed: false, onRetry: () => {} });

  test("shows markup typed into a name or reason as text and never runs it", () => {
    const html = show([{ ...event, actor: "<b>Asha</b>", reason: "<script>alert(1)</script>" }]);
    expect(html).not.toMatch(/<script|<b>/);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  test("lists the newest change first and the day it was received last", () => {
    const resumed: HistoryEvent = { ...event, sequence: 2, action: "resume", fromStage: "ON_HOLD", toStage: "RECEIVED", reason: null, reasonType: null };
    const entries = all(show([resumed, event]), "li");
    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatch(/^Resumed to Received/);
    expect(entries[1]).toMatch(/^Put on hold.*Reason \(Internal\): Waiting$/);
    expect(entries[2]).toBe("Received System · 7 Jan 2027");
  });
});

describe("dates and times on screen", () => {
  // Built from local time, so the result is the same in every time zone.
  test.each([
    ["just after midnight", 0, 5, "6 Jan 2027, 12:05 am"],
    ["just before noon", 11, 59, "6 Jan 2027, 11:59 am"],
    ["noon", 12, 0, "6 Jan 2027, 12:00 pm"],
    ["just before midnight", 23, 59, "6 Jan 2027, 11:59 pm"],
  ])("a change %s keeps its day and shows the right half of the day", (_name, hours, minutes, expected) => {
    expect(formatEventTime(new Date(2027, 0, 6, hours, minutes).toISOString())).toBe(expected);
  });

  test("the date in the header has the right weekday", () => {
    expect(formatToday("2027-01-11")).toBe("Mon, 11 Jan 2027");
    expect(formatToday("2027-01-03")).toBe("Sun, 3 Jan 2027");
  });
});
