import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST as POST_ACTION } from "../app/api/orders/[id]/actions/route";
import { GET as GET_ORDER } from "../app/api/orders/[id]/route";
import { GET as GET_LIST } from "../app/api/orders/route";
import { POST as POST_STATUS } from "../app/api/status/route";
import { StatusCard } from "../app/status/status-card";
import { priorityOf } from "../lib/priorities";
import type { OrderListItem } from "../lib/order-list";
import { isRejected, ranOutOn } from "../lib/rejection";
import { parseSeedRows, seedOrders } from "../lib/seed";
import { createTestDb } from "./test-db";

let testDb: ReturnType<typeof createTestDb>;
vi.mock("../lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/db")>()),
  getDb: () => testDb.db,
}));

const seedRows = parseSeedRows(
  JSON.parse(readFileSync(new URL("../orders.json", import.meta.url), "utf8")),
);
/** Received, and due on Tuesday 12 January 2027. */
const REFERENCE = "PT-1003";
const EMAIL = "mei.tanaka@example.com";
/** Already late on 11 January 2027. */
const LATE = "PT-1001";

beforeEach(async () => {
  setToday("2027-01-11");
  testDb = createTestDb();
  await seedOrders(testDb.db, seedRows);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await testDb.cleanUp();
});

function setToday(today: string) {
  vi.stubEnv("TODAY", today);
}

async function act(reference: string, body: Record<string, unknown>) {
  const { id, version } = await testDb.db.order.findUniqueOrThrow({ where: { reference } });
  const request = new Request("http://localhost", {
    method: "POST",
    body: JSON.stringify({ actor: "Ravi", expectedVersion: version, ...body }),
  });
  return POST_ACTION(request, { params: Promise.resolve({ id }) });
}

async function hold(reference: string, reasonType: string, reason = "Send a clearer scan") {
  expect((await act(reference, { action: "hold", reason, reasonType })).status).toBe(200);
}

async function details(reference: string) {
  const { id } = await testDb.db.order.findUniqueOrThrow({ where: { reference } });
  const response = await GET_ORDER(new Request("http://localhost"), { params: Promise.resolve({ id }) });
  return (await response.json()).order;
}

async function list(query = ""): Promise<OrderListItem[]> {
  return (await (await GET_LIST(new Request(`http://localhost/api/orders${query}`))).json()).orders;
}

async function look(reference = REFERENCE, email = EMAIL) {
  const body = JSON.stringify({ reference, email });
  return (await POST_STATUS(new Request("http://localhost", { method: "POST", body }))).json();
}

function card(status: Awaited<ReturnType<typeof look>>) {
  return renderToStaticMarkup(
    createElement(StatusCard, { status, headingRef: { current: null }, onReset: () => {} }),
  );
}

describe("what the customer sees", () => {
  test("a customer hold shows the hold, its reason and the date to fix it by", async () => {
    await hold(REFERENCE, "CUSTOMER");
    const status = await look();
    expect(status).toEqual({
      reference: REFERENCE,
      service: "FINGERPRINT",
      stage: "RECEIVED",
      updatedOn: "2027-01-11",
      message: expect.stringContaining("on hold"),
      problem: { reason: "Send a clearer scan", fixBy: "2027-01-12", rejected: false },
    });
    const html = card(status);
    expect(html).toContain("On hold</span>");
    expect(html).toContain("Send a clearer scan");
    expect(html).toContain("12 Jan 2027");
    expect(html).not.toContain("Ravi");
  });

  test("an internal hold gives the same answer as no hold, even after the due date", async () => {
    const before = await look();
    await hold(REFERENCE, "INTERNAL", "Our courier is late");
    for (const today of ["2027-01-11", "2027-02-01"]) {
      setToday(today);
      expect(await look()).toEqual({ ...before, updatedOn: "2027-01-11" });
    }
  });

  test("the reason disappears once the order resumes", async () => {
    await hold(REFERENCE, "CUSTOMER");
    await act(REFERENCE, { action: "resume" });
    expect(await look()).not.toHaveProperty("problem");
  });

  test("a rejected order says so, with the reason and the day it was rejected", async () => {
    await hold(REFERENCE, "CUSTOMER");
    setToday("2027-01-20");
    const status = await look();
    expect(status).toMatchObject({
      updatedOn: "2027-01-13",
      message: expect.stringContaining("rejected"),
      problem: { reason: "Send a clearer scan", rejected: true },
    });
    const html = card(status);
    expect(html).toContain("Rejected</span>");
    expect(html).not.toContain("On hold");
  });

  test("a reason typed as markup is shown as text", async () => {
    await hold(REFERENCE, "CUSTOMER", "<script>alert(1)</script>");
    expect(card(await look())).not.toContain("<script>");
  });
});

describe("when an order is rejected", () => {
  test("only the day after the due date, and then nothing can change it", async () => {
    await hold(REFERENCE, "CUSTOMER");
    setToday("2027-01-12");
    expect((await details(REFERENCE)).flag).toBe("AT_RISK");
    setToday("2027-01-13");
    expect(await details(REFERENCE)).toMatchObject({ flag: "REJECTED", stage: "ON_HOLD" });
    for (const body of [
      { action: "resume" },
      { action: "advance" },
      { action: "hold", reason: "x", reasonType: "INTERNAL" },
    ]) {
      const response = await act(REFERENCE, body);
      expect(response.status).toBe(409);
      expect((await response.json()).error).toContain("rejected");
    }
    expect(await details(REFERENCE)).toMatchObject({ version: 1, lastEventSequence: 1 });
  });

  test("a hold can still be cleared on the due date itself", async () => {
    await hold(REFERENCE, "CUSTOMER");
    setToday("2027-01-12");
    expect((await act(REFERENCE, { action: "resume" })).status).toBe(200);
    setToday("2027-01-13");
    expect((await details(REFERENCE)).flag).toBe("LATE");
  });

  test("never when the order was already late when it was held", async () => {
    await hold(LATE, "CUSTOMER");
    setToday("2027-03-01");
    expect((await details(LATE)).flag).toBe("LATE");
    expect((await look(LATE, "asha.menon@example.com")).problem).toMatchObject({ fixBy: null, rejected: false });
    expect((await act(LATE, { action: "resume" })).status).toBe(200);
  });

  test("never for an internal hold or one without a type", async () => {
    await hold(REFERENCE, "INTERNAL");
    setToday("2027-03-01");
    for (const reference of [REFERENCE, "PT-1004", "PT-1009"]) {
      expect((await details(reference)).flag).toBe("LATE");
    }
  });

  test("the list has its own filter for it and leaves it out of On hold", async () => {
    await hold(REFERENCE, "CUSTOMER");
    setToday("2027-01-13");
    expect((await list("?flag=REJECTED")).map(({ reference }) => reference)).toEqual([REFERENCE]);
    expect((await list("?stage=ON_HOLD")).map(({ reference }) => reference)).toEqual(["PT-1004", "PT-1009"]);
    expect(await list("?flag=LATE")).not.toContainEqual(expect.objectContaining({ reference: REFERENCE }));
    const [order] = await list("?flag=REJECTED");
    expect(priorityOf(order, "2027-01-13")).toBe("CLOSED");
  });

  test.each([
    ["a customer hold past its due date", {}, true],
    ["a hold placed on the due date", { stageSince: "2027-01-12" }, true],
    ["a hold placed after the due date", { stageSince: "2027-01-13" }, false],
    ["an internal hold", { holdReasonType: "INTERNAL" }, false],
    ["a hold without a type", { holdReasonType: null }, false],
    ["an order that is not on hold", { stage: "ISSUED" }, false],
  ])("%s", (_name, change, expected) => {
    const order = { stage: "ON_HOLD", stageSince: "2027-01-08", holdReasonType: "CUSTOMER", ...change };
    expect(isRejected(order, "2027-01-12", "2027-01-14")).toBe(expected);
  });

  test("the rejection date crosses months and years", () => {
    expect(ranOutOn("2027-01-29")).toBe("2027-01-30");
    expect(ranOutOn("2026-12-31")).toBe("2027-01-01");
  });
});

describe("when staff reject an order", () => {
  const reject = (reference: string, reason = "The form is not valid") => act(reference, { action: "reject", reason });

  test("the customer sees that it was rejected, why, and where it stopped", async () => {
    expect((await reject(REFERENCE)).status).toBe(200);
    const status = await look();
    expect(status).toEqual({
      reference: REFERENCE,
      service: "FINGERPRINT",
      stage: "RECEIVED",
      updatedOn: "2027-01-11",
      message: expect.stringContaining("rejected"),
      problem: { reason: "The form is not valid", fixBy: null, rejected: true },
    });
    const html = card(status);
    expect(html).toContain("Rejected</span>");
    expect(html).toContain("The form is not valid");
    expect(html).not.toContain("Ravi");
  });

  test("the operator and reason are kept, and nothing can change the order afterwards", async () => {
    await reject(REFERENCE);
    expect(await details(REFERENCE)).toMatchObject({
      stage: "REJECTED", heldFrom: "RECEIVED", flag: "REJECTED", rejectReason: "The form is not valid", version: 1,
    });
    const events = await testDb.db.orderEvent.findMany();
    expect(events).toMatchObject([
      { action: "reject", fromStage: "RECEIVED", toStage: "REJECTED", actor: "Ravi", reason: "The form is not valid", reasonType: null },
    ]);
    for (const body of [
      { action: "advance" },
      { action: "resume" },
      { action: "reject", reason: "Again" },
      { action: "hold", reason: "x", reasonType: "INTERNAL" },
    ]) {
      expect((await act(REFERENCE, body)).status).toBe(409);
    }
    expect(await testDb.db.orderEvent.count()).toBe(1);
  });

  test("an internal hold reason stays hidden when the held order is rejected", async () => {
    await hold(REFERENCE, "INTERNAL", "We suspect fraud");
    expect((await reject(REFERENCE)).status).toBe(200);
    expect(await details(REFERENCE)).toMatchObject({ heldFrom: "RECEIVED", holdReason: null, holdReasonType: null });
    const status = await look();
    expect(status.stage).toBe("RECEIVED");
    expect(JSON.stringify(status)).not.toMatch(/fraud|hold/i);
  });

  test.each(["PT-1003", "PT-1002", "PT-1001", "PT-1010", "PT-1009"])("%s can be rejected before delivery", async (reference) => {
    expect((await reject(reference)).status).toBe(200);
  });

  test("a delivered order cannot be rejected", async () => {
    expect((await reject("PT-1005")).status).toBe(409);
  });

  test.each([
    ["no reason", { reason: undefined }],
    ["a blank reason", { reason: "  " }],
    ["a blank name", { reason: "x", actor: " " }],
    ["a reason type", { reason: "x", reasonType: "INTERNAL" }],
  ])("400 for %s, and nothing changes", async (_name, body) => {
    expect((await act(REFERENCE, { action: "reject", ...body })).status).toBe(400);
    expect(await details(REFERENCE)).toMatchObject({ stage: "RECEIVED", version: 0 });
  });

  test("the Rejected stage and flag filters find both kinds of rejection", async () => {
    await hold(REFERENCE, "CUSTOMER");
    await reject("PT-1006");
    setToday("2027-01-13");
    for (const query of ["?stage=REJECTED", "?flag=REJECTED"]) {
      expect((await list(query)).map(({ reference }) => reference)).toEqual([REFERENCE, "PT-1006"]);
    }
  });

  test("rejecting the first of two matching orders clears the duplicate warning", async () => {
    await reject("PT-1007");
    expect((await details("PT-1008")).duplicateOf).toBeNull();
  });
});

test("an import cannot bring in a rejected order, because it would have no reason", () => {
  expect(() => parseSeedRows([{ ...seedRows[0], stage: "REJECTED" }])).toThrow(/stage must be one of/);
});

describe("possible duplicates", () => {
  test("PT-1008 is the only one in the sample data, and all 12 orders stay", async () => {
    const orders = await list();
    expect(orders).toHaveLength(12);
    const flagged = orders.filter((order) => order.duplicateOf);
    expect(flagged.map((order) => [order.reference, order.duplicateOf?.reference])).toEqual([["PT-1008", "PT-1007"]]);
    expect((await details("PT-1008")).duplicateOf).toEqual(flagged[0].duplicateOf);
    expect((await details("PT-1007")).duplicateOf).toBeNull();
  });

  test("a filter that hides the original does not hide the warning", async () => {
    await act("PT-1007", { action: "advance" });
    const orders = await list("?stage=RECEIVED");
    expect(orders.some(({ reference }) => reference === "PT-1007")).toBe(false);
    expect(orders.find(({ reference }) => reference === "PT-1008")?.duplicateOf?.reference).toBe("PT-1007");
  });

  test("the customer is never told", async () => {
    expect(JSON.stringify(await look("PT-1008", "priya.nair@example.com"))).not.toMatch(/duplicate|1007/i);
  });

  const first = { reference: "PT-1", customerName: "Ana Ruiz", receivedOn: "2027-01-04" };
  test.each<[string, object, object, string | null]>([
    ["capitals and spaces in the name", {}, { customerName: "  ana   RUIZ " }, "PT-1"],
    ["a different name", {}, { customerName: "Ana Ruis" }, null],
    ["a different email", {}, { email: "other@example.com" }, null],
    ["a different service", {}, { service: "APOSTILLE" }, null],
    ["an original delivered before the second order", { stage: "DELIVERED", stageSince: "2027-01-07" }, {}, null],
    ["an original delivered on the same day", { stage: "DELIVERED", stageSince: "2027-01-08" }, {}, null],
    ["an original delivered later", { stage: "DELIVERED", stageSince: "2027-01-11" }, {}, "PT-1"],
    ["an original that was rejected", { stage: "ON_HOLD", heldFrom: "RECEIVED", holdReason: "x", holdReasonType: "CUSTOMER", stageSince: "2027-01-05" }, {}, null],
    ["an original on an internal hold", { stage: "ON_HOLD", heldFrom: "RECEIVED", holdReason: "x", holdReasonType: "INTERNAL", stageSince: "2027-01-05" }, {}, "PT-1"],
  ])("%s", async (_name, original, second, expected) => {
    const base = { email: "ana@example.com", service: "FINGERPRINT", stage: "RECEIVED", stageSince: "2027-01-04" };
    await testDb.db.order.createMany({
      data: [
        { ...base, ...first, ...original },
        { ...base, ...first, reference: "PT-2", receivedOn: "2027-01-08", ...second },
      ],
    });
    expect((await details("PT-2")).duplicateOf?.reference ?? null).toBe(expected);
    expect((await details("PT-1")).duplicateOf).toBeNull();
    const orders = await list();
    expect(orders.find(({ reference }) => reference === "PT-2")?.duplicateOf?.reference ?? null).toBe(expected);
  });
});
