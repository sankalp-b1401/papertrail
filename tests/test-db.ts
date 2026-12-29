import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inject } from "vitest";
import { createDb } from "../lib/db";

/** A migrated, empty SQLite database in its own temporary folder. */
export function createTestDb() {
  const folder = mkdtempSync(join(tmpdir(), "papertrail-test-"));
  const file = join(folder, "test.db");
  copyFileSync(inject("templateDb"), file);
  const db = createDb(`file:${file.replaceAll("\\", "/")}`);

  return {
    db,
    async cleanUp() {
      await db.$disconnect();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
