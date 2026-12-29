import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const orders: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL("../orders.json", import.meta.url), "utf8"),
);

test("orders.json holds the 12 supplied orders with distinct references", () => {
  expect(orders).toHaveLength(12);
  expect(new Set(orders.map((order) => order.reference)).size).toBe(12);
});

test("untidy source values are kept as supplied", () => {
  const find = (reference: string) =>
    orders.find((order) => order.reference === reference);

  expect(find("PT-1003")?.email).toBe("Mei.Tanaka@Example.com ");
  expect(find("PT-1009")).toMatchObject({ stage: "ON_HOLD", holdReason: null });
});
