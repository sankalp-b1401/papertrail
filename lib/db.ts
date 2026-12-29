import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/prisma/client";

export function createDb(
  url = process.env.DATABASE_URL ?? "file:./prisma/dev.db",
) {
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

// Next.js reloads modules during development. Keeping the client on globalThis
// stops each reload from opening another connection.
const globalForDb = globalThis as unknown as { db?: PrismaClient };

export function getDb() {
  return (globalForDb.db ??= createDb());
}
