import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    templateDb: string;
  }
}

/** Migrates one empty database per run. Each test then works on its own copy. */
export default function setup(project: TestProject) {
  const folder = mkdtempSync(join(tmpdir(), "papertrail-template-"));
  const file = join(folder, "template.db");
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: `file:${file.replaceAll("\\", "/")}` },
    stdio: "pipe",
  });
  project.provide("templateDb", file);

  return () => rmSync(folder, { recursive: true, force: true });
}
