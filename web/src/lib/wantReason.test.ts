import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import {
  WANT_REASONS,
  isWantReason,
  reasonSummary,
  tallyReasons,
} from "./wantReason.ts";

test("WANT_REASONS：刺身・焼き・煮付け・揚げ・そのほか の順", () => {
  expect(WANT_REASONS.map((r) => r.label)).toEqual([
    "刺身",
    "焼き",
    "煮付け",
    "揚げ",
    "そのほか",
  ]);
});

test("isWantReason：決まった値だけ true", () => {
  expect(isWantReason("sashimi")).toBe(true);
  expect(isWantReason("other")).toBe(true);
  expect(isWantReason("刺身")).toBe(false);
  expect(isWantReason(null)).toBe(false);
  expect(isWantReason(undefined)).toBe(false);
});

test("tallyReasons：空なら 0 件・内訳なし", () => {
  expect(tallyReasons([])).toEqual({ total: 0, byReason: {} });
});

test("tallyReasons：理由なし（null）は総数にだけ数え、内訳に出さない", () => {
  expect(tallyReasons([{ reason: null }, { reason: null }])).toEqual({
    total: 2,
    byReason: {},
  });
});

test("tallyReasons：理由ごとに数え、総数は理由なしも含める", () => {
  const rows = [
    { reason: "sashimi" },
    { reason: "grill" },
    { reason: "sashimi" },
    { reason: null },
    { reason: "sashimi" },
  ];
  expect(tallyReasons(rows)).toEqual({
    total: 5,
    byReason: { sashimi: 3, grill: 1 },
  });
});

test("tallyReasons：未知の値は内訳に出さず、総数にだけ数える", () => {
  expect(tallyReasons([{ reason: "boil" }, { reason: "fry" }, {}])).toEqual({
    total: 3,
    byReason: { fry: 1 },
  });
});

test("reasonSummary：定数の順に「刺身 5・焼き 2」と並べ、0 件は出さない", () => {
  expect(reasonSummary({ grill: 2, sashimi: 5, other: 1 })).toBe(
    "刺身 5・焼き 2・そのほか 1",
  );
  expect(reasonSummary({ fry: 0, simmer: 4 })).toBe("煮付け 4");
});

test("reasonSummary：内訳が空なら空文字", () => {
  expect(reasonSummary({})).toBe("");
});

test("WANT_REASONS：DB の check 制約（0011）の値と同じ", () => {
  const sql = readFileSync(
    // vitest は web/ で動く。jsdom では import.meta.url が file URL にならない
    resolve(process.cwd(), "../supabase/migrations/0011_want_reason.sql"),
    "utf8",
  );
  const inList = /reason in \(([^)]*)\)/.exec(sql)?.[1] ?? "";
  const dbCodes = [...inList.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  expect(dbCodes.sort()).toEqual(WANT_REASONS.map((r) => r.code).sort());
});
