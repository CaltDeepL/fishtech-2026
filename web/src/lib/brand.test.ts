import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { BRANDS, BRAND_SOURCE, isBrand } from "./brand.ts";

test("BRANDS：「百万石の極み」の水産物 6 品目（候補 A）の順", () => {
  expect(BRANDS.map((b) => b.label)).toEqual([
    "加能ガニ",
    "香箱ガニ",
    "天然能登寒ぶり",
    "能登とり貝",
    "輪島海女採りあわび",
    "輪島海女採りさざえ",
  ]);
});

test("BRANDS：コードは重複せず、小文字の英数字と _ だけ（SQL の check 制約の値と同じ形）", () => {
  const codes = BRANDS.map((b) => b.code);
  expect(new Set(codes).size).toBe(codes.length);
  for (const c of codes) expect(c).toMatch(/^[a-z]+(_[a-z]+)*$/);
});

test("BRANDS：出荷時期の目安が全品目にあり、出典は県のページ（https）", () => {
  for (const b of BRANDS) expect(b.season, b.code).not.toBe("");
  expect(BRAND_SOURCE.url).toMatch(/^https:\/\//);
});

test("isBrand：許可リストのコードだけ true", () => {
  expect(isBrand("kano_gani")).toBe(true);
  expect(isBrand("wajima_sazae")).toBe(true);
  expect(isBrand("加能ガニ")).toBe(false);
  expect(isBrand("")).toBe(false);
  expect(isBrand(null)).toBe(false);
  expect(isBrand(undefined)).toBe(false);
});

test("BRANDS：DB の check 制約（0014）の値と同じ", () => {
  const sql = readFileSync(
    // vitest は web/ で動く。jsdom では import.meta.url が file URL にならない
    resolve(process.cwd(), "../supabase/migrations/0014_brand.sql"),
    "utf8",
  );
  const inList = /brand in \(([^)]*)\)/.exec(sql)?.[1] ?? "";
  const dbCodes = [...inList.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  expect(dbCodes.sort()).toEqual(BRANDS.map((b) => b.code).sort());
});
