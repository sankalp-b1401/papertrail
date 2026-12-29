import { readFileSync } from "node:fs";
import { createDb } from "../lib/db";
import { parseSeedRows, seedOrders } from "../lib/seed";

const file = new URL("../orders.json", import.meta.url);
const rows = parseSeedRows(JSON.parse(readFileSync(file, "utf8")));

const db = createDb();
try {
  const { added, skipped } = await seedOrders(db, rows);
  console.log(`Seed: ${added} added, ${skipped} already present`);
} finally {
  await db.$disconnect();
}
