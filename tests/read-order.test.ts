import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET as GET_HISTORY } from "../app/api/orders/[id]/history/route";
import { GET as GET_ORDER } from "../app/api/orders/[id]/route";
import { GET as GET_LIST } from "../app/api/orders/route";
import { POST as POST_STATUS } from "../app/api/status/route";
import { readOrder } from "../app/ops/orders/[id]/read-order";
import { type ActionRequest, performAction } from "../lib/order-actions";
import { parseSeedRows, seedOrders } from "../lib/seed";
import { createTestDb } from "./test-db";

let testDb: ReturnType<typeof createTestDb>;

// The routes open the app's own database, so point them at the test copy.
vi.mock("../lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/db")>()),
  getDb: () => testDb.db,
}));

const URL_1 = "/api/orders/one";
const live = () => new AbortController().signal;

afterEach(() => vi.unstubAllGlobals());

type Answer = number | "fails" | "offline";

/**
 * Answers the reads in turn. A number is lastEventSequence for the details and
 * the newest event for the history. Any read beyond the list fails the test.
 */
function stubReads(orders: Answer[], histories: Answer[], version = 0) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    expect(init?.method ?? "GET").toBe("GET");
    calls.push(url);
    const isHistory = url.endsWith("/history");
    const answer = (isHistory ? histories : orders).shift();
    if (answer === undefined) throw new Error(`Unexpected read of ${url}`);
    if (answer === "offline") throw new TypeError("offline");
    if (answer === "fails") return Response.json({ error: "x" }, { status: 500 });
    if (!isHistory) return Response.json({ order: { lastEventSequence: answer, version } });
    const events = Array.from({ length: answer }, (_, index) => ({ sequence: answer - index }));
    return Response.json({ events });
  });
  return calls;
}

function sequences(result: Awaited<ReturnType<typeof readOrder>>) {
  return {
    order: result?.order.data?.order.lastEventSequence,
    history: result?.history.data?.events[0]?.sequence ?? 0,
    inconsistent: result?.inconsistent,
  };
}

describe("one refresh cycle", () => {
  test.each([
    ["a seeded order without events", 0, 0],
    ["matching numbers", 3, 0],
    ["matching numbers with a different version", 3, 9],
  ])("%s is read once", async (_name, sequence, version) => {
    const calls = stubReads([sequence], [sequence], version);
    expect(sequences(await readOrder(URL_1, live()))).toEqual({
      order: sequence,
      history: sequence,
      inconsistent: false,
    });
    expect(calls).toEqual([URL_1, `${URL_1}/history`]);
  });

  test.each([
    ["history is newer", 3, 4],
    ["details are newer", 4, 3],
    ["the first event is missing", 1, 0],
  ])("if %s, both are read once more", async (_name, order, history) => {
    const calls = stubReads([order, 4], [history, 4]);
    expect(sequences(await readOrder(URL_1, live()))).toEqual({
      order: 4,
      history: 4,
      inconsistent: false,
    });
    expect(calls).toEqual([URL_1, `${URL_1}/history`, URL_1, `${URL_1}/history`]);
  });

  test("a second mismatch is reported, not read again, and a new cycle starts fresh", async () => {
    const calls = stubReads([3, 4, 5, 6], [4, 5, 6, 6]);
    expect((await readOrder(URL_1, live()))?.inconsistent).toBe(true);
    expect(calls).toHaveLength(4);

    // The next cycle may again read twice.
    expect(sequences(await readOrder(URL_1, live()))).toEqual({
      order: 6,
      history: 6,
      inconsistent: false,
    });
    expect(calls).toHaveLength(8);
  });

  test.each<[Answer, Answer, number, number]>([
    ["fails", 4, 500, 200],
    [3, "fails", 200, 500],
    ["offline", 4, 0, 200],
    [3, "offline", 200, 0],
    ["fails", "fails", 500, 500],
  ])("details %s and history %s are not compared", async (order, history, ...statuses) => {
    const calls = stubReads([order], [history]);
    const result = await readOrder(URL_1, live());
    expect([result?.order.status, result?.history.status]).toEqual(statuses);
    expect(result?.inconsistent).toBe(false);
    expect(calls).toHaveLength(2);
  });

  test("a read that fails during the second attempt is reported as that failure", async () => {
    const calls = stubReads([3, 4], [4, "fails"]);
    const result = await readOrder(URL_1, live());
    expect(result).toMatchObject({ order: { status: 200 }, history: { status: 500 }, inconsistent: false });
    expect(calls).toHaveLength(4);
  });

  test("a replaced cycle reports nothing and sends nothing more", async () => {
    const calls = stubReads([3], [4]);
    const controller = new AbortController();
    const onFirstOrder = vi.fn();
    const cycle = readOrder(URL_1, controller.signal, onFirstOrder);
    controller.abort();
    expect(await cycle).toBeNull();
    expect(onFirstOrder).not.toHaveBeenCalled();
    expect(calls).toHaveLength(2);
  });

  test("the early details are reported once, from the first read", async () => {
    stubReads([3, 4], [4, 4]);
    const onFirstOrder = vi.fn();
    await readOrder(URL_1, live(), onFirstOrder);
    expect(onFirstOrder).toHaveBeenCalledOnce();
    expect(onFirstOrder.mock.calls[0][0].data.order.lastEventSequence).toBe(3);
  });
});

describe("with the real endpoints", () => {
  const seedRows = parseSeedRows(
    JSON.parse(readFileSync(new URL("../orders.json", import.meta.url), "utf8")),
  );
  let id: string;

  beforeEach(async () => {
    testDb = createTestDb();
    await seedOrders(testDb.db, seedRows);
    ({ id } = await testDb.db.order.findUniqueOrThrow({ where: { reference: "PT-1003" } }));
  });
  afterEach(() => testDb.cleanUp());

  async function change(action: ActionRequest["action"], reason: string | null = null) {
    const { version } = await testDb.db.order.findUniqueOrThrow({ where: { id } });
    const request = { action, reason, reasonType: reason ? ("INTERNAL" as const) : null, actor: "Ravi", expectedVersion: version };
    await performAction(testDb.db, id, request, "2027-01-11");
  }

  async function readAll() {
    return {
      orders: await testDb.db.order.findMany({ orderBy: { id: "asc" } }),
      events: await testDb.db.orderEvent.findMany(),
    };
  }

  /** Sends reads to the routes. between runs after the first details answer. */
  function useRoutes(between?: () => Promise<void>) {
    const calls: string[] = [];
    let first: Promise<Response> | undefined;
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      const context = { params: Promise.resolve({ id }) };
      const request = new Request(`http://localhost${url}`);
      if (!url.endsWith("/history")) {
        const answer = GET_ORDER(request, context);
        first ??= answer.then(async (response) => {
          await between?.();
          return response;
        });
        return calls.length === 1 ? first : answer;
      }
      await first;
      return GET_HISTORY(request, context);
    });
    return calls;
  }

  test("another operator's change between the reads is picked up, and nothing is written", async () => {
    await change("hold", "Waiting");
    let afterChange: Awaited<ReturnType<typeof readAll>> | undefined;
    const calls = useRoutes(async () => {
      await change("resume");
      afterChange = await readAll();
    });
    const result = await readOrder(`/api/orders/${id}`, live());
    expect(calls).toHaveLength(4);
    expect(result?.inconsistent).toBe(false);
    expect(result?.order.data?.order).toMatchObject({ stage: "RECEIVED", lastEventSequence: 2 });
    expect(result?.history.data?.events[0]).toMatchObject({ sequence: 2, toStage: "RECEIVED" });
    expect(await readAll()).toEqual(afterChange);
  });

  test("a version that moved without an event causes no second read", async () => {
    await change("advance");
    await testDb.db.order.update({ where: { id }, data: { version: { increment: 5 } } });
    const calls = useRoutes();
    const result = await readOrder(`/api/orders/${id}`, live());
    expect(result?.order.data?.order).toMatchObject({ version: 6, lastEventSequence: 1 });
    expect(result?.inconsistent).toBe(false);
    expect(calls).toHaveLength(2);
  });

  test("the staff list and customer status do not carry the number", async () => {
    await change("advance");
    const list = await (await GET_LIST(new Request("http://localhost/api/orders"))).json();
    for (const order of list.orders) {
      expect(Object.keys(order).sort()).toEqual([
        "dueDate", "duplicateOf", "flag", "heldFrom", "id", "neededBy", "receivedOn", "reference", "service", "stage", "version",
      ]);
    }
    const status = await POST_STATUS(
      new Request("http://localhost/api/status", {
        method: "POST",
        body: JSON.stringify({ reference: "PT-1003", email: "mei.tanaka@example.com" }),
      }),
    );
    expect(Object.keys(await status.json()).sort()).toEqual([
      "message", "reference", "service", "stage", "updatedOn",
    ]);
  });
});
