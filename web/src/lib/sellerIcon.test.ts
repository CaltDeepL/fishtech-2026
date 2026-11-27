import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { SELLER_ICONS, findSellerIcon, isSellerIcon } from "./sellerIcon";

test("isSellerIcon：決まったキーだけ true（絵文字・大文字・空は false）", () => {
  expect(isSellerIcon("boat")).toBe(true);
  expect(isSellerIcon("shrimp")).toBe(true);
  expect(isSellerIcon("⛵")).toBe(false);
  expect(isSellerIcon("Boat")).toBe(false);
  expect(isSellerIcon("")).toBe(false);
  expect(isSellerIcon(null)).toBe(false);
  expect(isSellerIcon(1)).toBe(false);
});

test("findSellerIcon：キーから絵文字と表示名を引く。決まったキー以外は null", () => {
  expect(findSellerIcon("boat")).toEqual({ key: "boat", emoji: "⛵", label: "船" });
  expect(findSellerIcon("ship")).toBeNull();
  expect(findSellerIcon(null)).toBeNull();
  expect(findSellerIcon(undefined)).toBeNull();
});

test("SELLER_ICONS：キーと絵文字が重ならない", () => {
  expect(new Set(SELLER_ICONS.map((i) => i.key)).size).toBe(SELLER_ICONS.length);
  expect(new Set(SELLER_ICONS.map((i) => i.emoji)).size).toBe(SELLER_ICONS.length);
});

test("SELLER_ICONS：DB の check 制約（0012）の値と同じ", () => {
  const sql = readFileSync(
    // vitest は web/ で動く。jsdom では import.meta.url が file URL にならない
    resolve(process.cwd(), "../supabase/migrations/0012_seller_profile.sql"),
    "utf8",
  );
  const inList = /seller_icon in \(([^)]*)\)/.exec(sql)?.[1] ?? "";
  const dbKeys = [...inList.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  expect(dbKeys.sort()).toEqual(SELLER_ICONS.map((i) => i.key).sort());
});
