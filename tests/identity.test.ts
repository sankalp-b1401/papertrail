import { exec } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createDb } from "../lib/db";
import { createTestDb, UUID_V4 } from "./test-db";

const run = promisify(exec);

const order = {
  reference: "PT-1",
  customerName: "Test Customer",
  email: "test@example.com",
  service: "APOSTILLE",
  receivedOn: "2027-01-04",
  stage: "RECEIVED",
  stageSince: "2027-01-04",
};
const event = {
  sequence: 1,
  action: "advance",
  fromStage: "RECEIVED",
  toStage: "DOCS_CHECKED",
  actor: "Asha",
  atUtc: new Date("2027-01-11T09:00:00Z"),
};

describe("keys and relations", () => {
  let testDb: ReturnType<typeof createTestDb>;
  beforeEach(() => {
    testDb = createTestDb();
  });
  afterEach(() => testDb.cleanUp());

  test("an order has a UUIDv4 and starts with no events", async () => {
    const saved = await testDb.db.order.create({
      data: order,
      include: { events: true },
    });
    expect(saved.id).toMatch(UUID_V4);
    expect(saved).toMatchObject({ version: 0, lastEventSequence: 0, events: [] });
  });

  test("an event number is unique within its order, not across orders", async () => {
    const { db } = testDb;
    const a = await db.order.create({
      data: { ...order, events: { create: event } },
    });
    await db.order.create({
      data: { ...order, reference: "PT-2", events: { create: event } },
    });
    await expect(
      db.orderEvent.create({ data: { ...event, orderId: a.id } }),
    ).rejects.toMatchObject({ code: "P2002" });
    expect(await db.orderEvent.count()).toBe(2);
  });

  test("rejects a zero event number and a negative counter", async () => {
    const { db } = testDb;
    const { id } = await db.order.create({ data: order });
    await expect(
      db.orderEvent.create({ data: { ...event, orderId: id, sequence: 0 } }),
    ).rejects.toThrow();
    await expect(
      db.order.update({ where: { id }, data: { lastEventSequence: -1 } }),
    ).rejects.toThrow();
  });

  test("correcting a reference keeps the history", async () => {
    const { db } = testDb;
    const { id } = await db.order.create({
      data: { ...order, events: { create: event } },
    });
    await db.order.update({ where: { id }, data: { reference: "PT-2" } });
    expect(
      await db.orderEvent.count({ where: { order: { reference: "PT-2" } } }),
    ).toBe(1);
  });

  test("rejects an event for an unknown order", async () => {
    const { db } = testDb;
    await expect(
      db.orderEvent.create({ data: { ...event, orderId: crypto.randomUUID() } }),
    ).rejects.toMatchObject({ code: "P2003" });
    expect(await db.orderEvent.count()).toBe(0);
  });

  test("refuses to delete an order that has events", async () => {
    const { db } = testDb;
    const { id } = await db.order.create({
      data: { ...order, events: { create: event } },
    });
    await expect(db.order.delete({ where: { id } })).rejects.toThrow();
    expect(await db.order.count()).toBe(1);
    expect(await db.orderEvent.count()).toBe(1);
  });

  test("rejects a duplicate reference", async () => {
    const { db } = testDb;
    await db.order.create({ data: order });
    await expect(db.order.create({ data: order })).rejects.toMatchObject({
      code: "P2002",
    });
  });
});

describe.concurrent("upgrading a database that already has history", () => {
  const INIT = "20261229203213_init";
  const UUID_IDENTITY = "20261229220000_uuid_v4_identity";
  type Row = Record<string, string | number | null>;

  /** A database that starts empty and is upgraded one migration at a time. */
  function createOldDb() {
    const folder = mkdtempSync(join(tmpdir(), "papertrail-upgrade-"));
    const url = `file:${join(folder, "old.db").replaceAll("\\", "/")}`;
    const config = join(folder, "old.config.mjs");
    writeFileSync(
      config,
      `export default ${JSON.stringify({
        schema: join(process.cwd(), "prisma/schema.prisma"),
        migrations: { path: join(folder, "migrations") },
        datasource: { url },
      })};`,
    );
    const db = createDb(url);

    async function deploy(configFile: string) {
      await db.$disconnect();
      await run(`npx prisma migrate deploy --config "${configFile}"`, {
        env: { ...process.env, DATABASE_URL: url },
      });
    }

    return {
      db,
      /** Applies only the named migrations. */
      deployOnly(...names: string[]) {
        for (const name of [...names, "migration_lock.toml"]) {
          cpSync(
            join("prisma/migrations", name),
            join(folder, "migrations", name),
            { recursive: true },
          );
        }
        return deploy(config);
      },
      /** Applies everything in the project, as a real upgrade does. */
      deployAll: () => deploy("prisma.config.ts"),
      // The current client does not know the old tables, so use plain SQL.
      async insert(table: "Order" | "OrderEvent", rows: readonly Row[]) {
        for (const row of rows) {
          const columns = Object.keys(row);
          await db.$executeRawUnsafe(
            `INSERT INTO "${table}" (${columns.join()}) VALUES (${columns.map(() => "?").join()})`,
            ...Object.values(row),
          );
        }
      },
      query: (sql: string) => db.$queryRawUnsafe<Row[]>(sql),
      /** Every row, table and index, to prove a failed upgrade changed nothing. */
      async snapshot() {
        return [
          await db.$queryRawUnsafe(`SELECT * FROM "Order"`),
          await db.$queryRawUnsafe(
            `SELECT *, CAST(atUtc AS TEXT) AS rawTime FROM "OrderEvent"`,
          ),
          await db.$queryRawUnsafe(
            `SELECT name, sql FROM sqlite_master WHERE tbl_name <> '_prisma_migrations'`,
          ),
        ];
      },
      async cleanUp() {
        await db.$disconnect();
        rmSync(folder, { recursive: true, force: true });
      },
    };
  }

  const held = {
    ...order,
    reference: "PT-1",
    neededBy: "2027-01-20",
    stage: "ON_HOLD",
    heldFrom: "DOCS_CHECKED",
    holdReason: "Scan unreadable",
    version: 2,
  };
  const active = {
    ...order,
    reference: "PT-2",
    neededBy: null,
    stage: "DOCS_CHECKED",
    heldFrom: null,
    holdReason: null,
    version: 1,
  };
  const advance = {
    action: "advance",
    fromStage: "RECEIVED",
    toStage: "DOCS_CHECKED",
    reason: null,
  };
  const hold = {
    action: "hold",
    fromStage: "DOCS_CHECKED",
    toStage: "ON_HOLD",
    reason: "Scan unreadable",
  };
  const EVENT_COLUMNS =
    "e.action, e.fromStage, e.toStage, e.reason, e.actor, CAST(e.atUtc AS TEXT) AS atUtc";

  test("01A keeps every value and gives each event to its original order", async () => {
    const old = createOldDb();
    try {
      // Interleaved, so matching events to orders by position would be caught.
      const events = [
        { orderReference: "PT-1", ...advance, actor: "Asha", atUtc: "2027-01-05T09:00:00.123+00:00" },
        { orderReference: "PT-2", ...advance, actor: "Ravi", atUtc: "2027-01-05T10:00:00.000+00:00" },
        { orderReference: "PT-1", ...hold, actor: "Meera", atUtc: "2027-01-06T09:30:00.456+00:00" },
      ];
      await old.deployOnly(INIT);
      await old.insert("Order", [held, active]);
      await old.insert("OrderEvent", events);
      await old.deployOnly(INIT, UUID_IDENTITY);

      const orders = await old.query(`SELECT * FROM "Order" ORDER BY reference`);
      expect(orders.map(({ id: _id, ...rest }) => rest)).toEqual([held, active]);

      const migrated = await old.query(
        `SELECT e.id, o.reference AS orderReference, ${EVENT_COLUMNS}
         FROM "OrderEvent" e JOIN "Order" o ON o.id = e.orderId ORDER BY e.atUtc`,
      );
      expect(migrated.map(({ id: _id, ...rest }) => rest)).toEqual(events);

      const ids = [...orders, ...migrated].map((row) => row.id);
      for (const id of ids) expect(id).toMatch(UUID_V4);
      expect(new Set(ids).size).toBe(5);
      expect(await old.query("PRAGMA foreign_key_check")).toEqual([]);
    } finally {
      await old.cleanUp();
    }
  }, 60_000);

  test("01A stops and changes nothing if an event has no order", async () => {
    const old = createOldDb();
    try {
      await old.deployOnly(INIT);
      await old.insert("Order", [held]);
      await old.db.$executeRawUnsafe("PRAGMA foreign_keys=OFF");
      await old.insert("OrderEvent", [
        { orderReference: "PT-404", ...advance, actor: "Asha", atUtc: "2027-01-05T09:00:00.000+00:00" },
      ]);
      const before = await old.snapshot();

      await expect(old.deployAll()).rejects.toMatchObject({
        stderr: expect.stringContaining("new_OrderEvent.orderId"),
      });
      expect(await old.snapshot()).toEqual(before);
    } finally {
      await old.cleanUp();
    }
  }, 60_000);

  const uuid = (digit: string) =>
    `${digit.repeat(8)}-0000-4000-8000-000000000000`;

  test("01B numbers each order's events by time, then by old UUID", async () => {
    const old = createOldDb();
    try {
      const orders = [
        { id: uuid("1"), ...held, version: 9 },
        { id: uuid("2"), ...active },
        { id: uuid("3"), ...active, reference: "PT-3", version: 4 },
      ];
      const nine = "2027-01-05T09:00:00.123+00:00";
      const ten = "2027-01-05T10:00:00.000+00:00";
      // Stored out of order. "b" and "c" are tied, and "c" was inserted first.
      const events = [
        { id: uuid("c"), orderId: uuid("1"), ...hold, actor: "tie, later UUID", atUtc: ten },
        { id: uuid("e"), orderId: uuid("2"), ...advance, actor: "other order", atUtc: ten },
        { id: uuid("d"), orderId: uuid("1"), ...advance, actor: "earliest", atUtc: nine },
        { id: uuid("b"), orderId: uuid("1"), ...hold, actor: "tie, earlier UUID", atUtc: ten },
      ];
      await old.deployOnly(INIT, UUID_IDENTITY);
      await old.insert("Order", orders);
      await old.insert("OrderEvent", events);
      await old.deployAll();

      const counters = [3, 1, 0];
      expect(await old.query(`SELECT * FROM "Order" ORDER BY reference`)).toEqual(
        orders.map((row, index) => ({
          ...row,
          // A hold from before reason types existed stays without one.
          holdReasonType: null,
          rejectReason: null,
          lastEventSequence: counters[index],
        })),
      );
      const migrated = await old.query(
        `SELECT e.orderId, e.sequence, ${EVENT_COLUMNS}
         FROM "OrderEvent" e ORDER BY e.orderId, e.sequence`,
      );
      const numbered = (index: number, sequence: number) => {
        const { id: _id, ...rest } = events[index]!;
        return { ...rest, sequence };
      };
      expect(migrated).toEqual([
        numbered(2, 1),
        numbered(3, 2),
        numbered(0, 3),
        numbered(1, 1),
      ]);
      expect(await old.query("PRAGMA foreign_key_check")).toEqual([]);
      expect(
        await old.query(
          `SELECT name FROM sqlite_master WHERE name LIKE '%atUtc%' OR name LIKE '%check'`,
        ),
      ).toEqual([]);
    } finally {
      await old.cleanUp();
    }
  }, 60_000);

  test("01B stops and changes nothing if an event has no order", async () => {
    const old = createOldDb();
    try {
      await old.deployOnly(INIT, UUID_IDENTITY);
      await old.insert("Order", [{ id: uuid("1"), ...held }]);
      await old.db.$executeRawUnsafe("PRAGMA foreign_keys=OFF");
      await old.insert("OrderEvent", [
        { id: uuid("a"), orderId: uuid("1"), ...advance, actor: "Asha", atUtc: "2027-01-05T09:00:00.000+00:00" },
        { id: uuid("b"), orderId: uuid("9"), ...advance, actor: "Ravi", atUtc: "2027-01-05T09:00:00.000+00:00" },
      ]);
      const before = await old.snapshot();

      await expect(old.deployAll()).rejects.toMatchObject({
        stderr: expect.stringContaining("FOREIGN KEY constraint failed"),
      });
      expect(await old.snapshot()).toEqual(before);
    } finally {
      await old.cleanUp();
    }
  }, 60_000);
});
