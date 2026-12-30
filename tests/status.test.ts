import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../app/api/status/route";
import { performAction } from "../lib/order-actions";
import { parseSeedRows, seedOrders } from "../lib/seed";
import { createTestDb } from "./test-db";

let testDb: ReturnType<typeof createTestDb>;
let failure: Error | null;

// The route opens the app's own database, so point it at the test copy.
vi.mock("../lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/db")>()),
  getDb: () => {
    if (failure) throw failure;
    return testDb.db;
  },
}));

const seedRows = parseSeedRows(
  JSON.parse(readFileSync(new URL("../orders.json", import.meta.url), "utf8")),
);
const NO_MATCH =
  "We couldn’t find an order with those details. Check both fields and try again.";

beforeEach(async () => {
  failure = null;
  testDb = createTestDb();
  await seedOrders(testDb.db, seedRows);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await testDb.cleanUp();
});

/** Sends text as it is, or anything else as JSON. */
function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/status", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function look(reference: string, email: string) {
  const response = await post({ reference, email });
  return {
    status: response.status,
    headers: [...response.headers],
    text: await response.text(),
  };
}

describe("a matching reference and email", () => {
  // toEqual on the whole body also proves that nothing else is sent.
  test.each([
    ["PT-1003", "mei.tanaka@example.com", "FINGERPRINT", "RECEIVED", "2027-01-07", "We’ve received your order."],
    ["PT-1002", "daniel.okoro@example.com", "APOSTILLE", "DOCS_CHECKED", "2027-01-04", "We’ve checked your documents."],
    ["PT-1001", "asha.menon@example.com", "POLICE_CERT", "SUBMITTED", "2026-12-30", "We’ve submitted your application."],
    ["PT-1010", "elif.kaya@example.com", "APOSTILLE", "ISSUED", "2027-01-08", "Your document has been issued."],
    ["PT-1005", "sara.haddad@example.com", "APOSTILLE", "DELIVERED", "2027-01-05", "Your document has been delivered."],
    // Both are on hold. The customer sees the stage they were held at.
    ["PT-1004", "lucas.pereira@example.com", "POLICE_CERT", "RECEIVED", "2027-01-06", "We’ve received your order."],
    ["PT-1009", "owen.clarke@example.com", "POLICE_CERT", "DOCS_CHECKED", "2026-12-29", "We’ve checked your documents."],
  ])("%s gives only the public fields", async (reference, email, service, stage, updatedOn, message) => {
    const response = await post({ reference, email });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ reference, service, stage, updatedOn, message });
  });

  test("ignores capitals and spaces around either value", async () => {
    const response = await post({ reference: " pt-1003 ", email: " Mei.Tanaka@Example.COM " });
    expect(await response.json()).toMatchObject({ reference: "PT-1003", stage: "RECEIVED" });
  });

  test("finds each order of a customer who has two", async () => {
    for (const reference of ["PT-1007", "PT-1008"]) {
      expect((await look(reference, "priya.nair@example.com")).status).toBe(200);
    }
  });

  test("a hold made by staff is never mentioned", async () => {
    const { id } = await testDb.db.order.findUniqueOrThrow({ where: { reference: "PT-1003" } });
    const change = { actor: "Ravi", today: "2027-01-11" };
    await performAction(testDb.db, id, { action: "hold", actor: change.actor, expectedVersion: 0, reason: "Fee unpaid", reasonType: "INTERNAL" }, change.today);
    const held = await look("PT-1003", "mei.tanaka@example.com");
    expect(JSON.parse(held.text)).toEqual({
      reference: "PT-1003",
      service: "FINGERPRINT",
      stage: "RECEIVED",
      updatedOn: "2027-01-11",
      message: "We’ve received your order.",
    });
    expect(held.text).not.toMatch(/hold|held|Ravi|Fee unpaid/i);
    await performAction(testDb.db, id, { action: "resume", actor: change.actor, expectedVersion: 1, reason: null, reasonType: null }, change.today);
    // Resuming on the same day changes nothing that the customer can see.
    expect(await look("PT-1003", "mei.tanaka@example.com")).toEqual(held);
  });
});

describe("details that do not match", () => {
  test("every mismatch gives exactly the same answer", async () => {
    const answers = await Promise.all([
      look("PT-1003", "nobody@example.com"), // real reference only
      look("PT-9999", "mei.tanaka@example.com"), // real email only
      look("PT-9999", "nobody@example.com"), // neither
      look("PT-1003", "asha.menon@example.com"), // both real, different orders
      look("PT-1003", "not an email"),
      look("PT-100%", "mei.tanaka@example.com"),
      look("PT-1003", "' OR 1=1 --"),
    ]);
    expect(answers[0].status).toBe(404);
    expect(JSON.parse(answers[0].text)).toEqual({ error: NO_MATCH });
    for (const answer of answers) expect(answer).toEqual(answers[0]);
  });
});

describe("requests that cannot be checked", () => {
  test.each<[string, unknown]>([
    ["invalid JSON", "{"],
    ["null", null],
    ["a list", []],
    ["no email", { reference: "PT-1003" }],
    ["no reference", { email: "mei.tanaka@example.com" }],
    ["a blank email", { reference: "PT-1003", email: "  " }],
    ["a search condition as email", { reference: "PT-1003", email: { not: "" } }],
    ["a search condition as reference", { reference: { startsWith: "PT" }, email: "mei.tanaka@example.com" }],
  ])("400 for %s", async (_name, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(Object.keys(await response.json())).toEqual(["error"]);
  });

  test.each<[string, Record<string, unknown>]>([
    ["a staff field", { stage: "DELIVERED" }],
    ["an order ID", { id: crypto.randomUUID() }],
    ["an unknown field", { extra: true }],
    ["an empty field", { note: null }],
    ["a different spelling", { Email: "mei.tanaka@example.com" }],
  ])("400 for %s, whether or not the pair matches", async (_name, extra) => {
    const answers = await Promise.all(
      ["mei.tanaka@example.com", "nobody@example.com"].map(async (email) => {
        const response = await post({ reference: "PT-1003", email, ...extra });
        return { status: response.status, text: await response.text() };
      }),
    );
    expect(answers[0].status).toBe(400);
    expect(Object.keys(JSON.parse(answers[0].text))).toEqual(["error"]);
    expect(answers[1]).toEqual(answers[0]);
  });

  test("500 without details, and the log does not name the customer", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    failure = new Error("failed for mei.tanaka@example.com PT-1003");
    const answer = await look("PT-1003", "mei.tanaka@example.com");
    expect(answer.status).toBe(500);
    expect(log).toHaveBeenCalledOnce();
    expect(answer.text + JSON.stringify(log.mock.calls)).not.toMatch(/mei\.tanaka|PT-1003/);
  });
});
