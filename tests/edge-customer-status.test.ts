import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../app/api/status/route";
import { GeneralHelp, TrackingHelp } from "../app/help-content";
import { StatusCard } from "../app/status/status-card";
import { type ActionRequest, performAction } from "../lib/order-actions";
import type { PublicStatus } from "../lib/public-status";
import { parseSeedRows, seedOrders } from "../lib/seed";
import { createTestDb } from "./test-db";

let testDb: ReturnType<typeof createTestDb>;

// The route opens the app's own database, so point it at the test copy.
vi.mock("../lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/db")>()),
  getDb: () => testDb.db,
}));

const seedRows = parseSeedRows(
  JSON.parse(readFileSync(new URL("../orders.json", import.meta.url), "utf8")),
);

beforeEach(async () => {
  testDb = createTestDb();
  await seedOrders(testDb.db, seedRows);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await testDb.cleanUp();
});

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/status", { method: "POST", body: JSON.stringify(body) }),
  );
}

async function look(reference: string, email: string): Promise<PublicStatus> {
  const response = await post({ reference, email });
  expect(response.status).toBe(200);
  return response.json();
}

/** The page a customer sees for this answer. */
function card(status: PublicStatus) {
  return renderToStaticMarkup(
    createElement(StatusCard, { status, headingRef: { current: null }, onReset: () => {} }),
  );
}

async function change(reference: string, action: ActionRequest["action"], today: string) {
  const { id, version } = await testDb.db.order.findUniqueOrThrow({ where: { reference } });
  const reason = action === "hold" ? "Fee unpaid" : null;
  await performAction(testDb.db, id, { action, actor: "Ravi", expectedVersion: version, reason, reasonType: reason && "INTERNAL" }, today);
}

describe("what a customer can learn about a hold", () => {
  const SECRETS = /hold|held|pause|passport|unreadable|unpaid|ravi/i;

  test.each([
    ["PT-1004", "lucas.pereira@example.com", "Received"],
    ["PT-1009", "owen.clarke@example.com", "Documents checked"],
  ])("the page for the held order %s shows its earlier stage and no sign of the hold", async (reference, email, stage) => {
    const html = card(await look(reference, email));
    expect(html).toContain(`>${stage}</span>`);
    expect(html).not.toMatch(SECRETS);
  });

  test("a hold on the day of the last change leaves the customer's page exactly the same", async () => {
    const email = "mei.tanaka@example.com";
    const before = card(await look("PT-1003", email));
    await change("PT-1003", "hold", "2027-01-07");
    expect(card(await look("PT-1003", email))).toBe(before);
  });

  test.each([
    ["landing", GeneralHelp, "What is PaperTrail?"],
    ["status", TrackingHelp, "What does each stage mean?"],
  ])("the help on the %s page says nothing about a real hold", (_name, Content, heading) => {
    const html = renderToStaticMarkup(createElement(Content));
    expect(html).toContain(heading);
    expect(html).not.toMatch(/internal|passport|unreadable|unpaid|ravi/i);
  });
});

test("the customer sees each new stage as soon as staff save it", async () => {
  const seen = [];
  for (const today of ["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14"]) {
    await change("PT-1003", "advance", today);
    const { stage, updatedOn } = await look("PT-1003", "mei.tanaka@example.com");
    seen.push([stage, updatedOn]);
  }
  expect(seen).toEqual([
    ["DOCS_CHECKED", "2027-01-11"],
    ["SUBMITTED", "2027-01-12"],
    ["ISSUED", "2027-01-13"],
    ["DELIVERED", "2027-01-14"],
  ]);
});

test("a customer with two orders sees the one they asked for", async () => {
  await change("PT-1007", "advance", "2027-01-11");
  const email = "priya.nair@example.com";
  expect(await look("PT-1007", email)).toMatchObject({ reference: "PT-1007", stage: "DOCS_CHECKED" });
  expect(await look("PT-1008", email)).toMatchObject({ reference: "PT-1008", stage: "RECEIVED" });
});

test.each([
  ["a null character", "PT-1003\u0000", "mei.tanaka@example.com"],
  ["half of an emoji", "PT-1003", "mei.tanaka@example.com\ud83d"],
  ["a very long email", "PT-1003", `${"a".repeat(100_000)}@example.com`],
  ["a wildcard", "PT-100_", "mei.tanaka@example.com"],
  ["a wildcard email", "PT-1003", "%"],
])("%s in the details is an ordinary mismatch, not a failure", async (_name, reference, email) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const mismatch = await post({ reference: "PT-9999", email: "nobody@example.com" });
  const response = await post({ reference, email });
  expect(response.status).toBe(404);
  expect(await response.text()).toBe(await mismatch.text());
  expect(log).not.toHaveBeenCalled();
});
