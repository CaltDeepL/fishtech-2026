import { expect, test } from "vitest";
import type { FishCard, Lot } from "./auction";
import { matchesQuery, shownPrice, sortFish, sortLots } from "./search";

const NOW = new Date("2026-11-27T10:00:00+09:00");
const ago = (min: number) =>
  new Date(NOW.getTime() - min * 60_000).toISOString();

const base: Lot = {
  id: "a",
  seller: "輪島港 山田水産",
  species: "ノドグロ",
  amount_kg: 2,
  method: "神経締め",
  origin: "石川県輪島",
  landed_at: ago(180),
  start_price: 10000,
  floor_price: 5000,
  starts_at: ago(5), // 競り中。decline 10 分で半分まで下がった → 7500
  duration_sec: 1800,
  decline_sec: 600,
  description: "刺身でどうぞ",
  buyer: null,
  buyer_region: null,
  buyer_kind: "business",
  sold_price: null,
  sold_at: null,
  created_at: ago(10),
  wants_count: 3,
  wants_by_reason: {},
  shipping_payer: "seller",
  portions: 1,
  lot_portions: [{ id: "p1", no: 1, sold_at: null }],
  photo_url: null,
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  brand: null,
  seller_face_url: null,
};

test("matchesQuery：魚種・産地・締め方・出品者・説明文のどれかに含まれれば通す", () => {
  for (const q of ["ノドグロ", "輪島", "神経締め", "山田水産", "刺身"]) {
    expect(matchesQuery(base, q)).toBe(true);
  }
  expect(matchesQuery(base, "ブリ")).toBe(false);
});

test("matchesQuery：ひらがな・カタカナ、全角・半角、英字の大小の違いは区別しない", () => {
  expect(matchesQuery(base, "のどぐろ")).toBe(true);
  expect(matchesQuery(base, "ﾉﾄﾞｸﾞﾛ")).toBe(true);
  expect(matchesQuery({ ...base, species: "Ｓａｂａ" }, "saba")).toBe(true);
});

test("matchesQuery：空白（全角も）で区切った言葉は、すべて含むものだけ。空の検索はすべて通す", () => {
  expect(matchesQuery(base, "輪島　神経締め")).toBe(true);
  expect(matchesQuery(base, "輪島 活け")).toBe(false);
  expect(matchesQuery(base, "")).toBe(true);
  expect(matchesQuery(base, "   ")).toBe(true);
});

test("matchesQuery：項目をまたいでは一致しない。説明文が無くても動く", () => {
  // 産地の末尾「輪島」と締め方の先頭「神経」をつなげた「島神」は、どの項目にも無い
  expect(matchesQuery(base, "島神")).toBe(false);
  expect(matchesQuery({ ...base, description: null }, "刺身")).toBe(false);
});

test("sortLots：標準（元の並びのまま）・人気順・値段の安い順・高い順。同じ値どうしは元の並び。元の配列は変えない", () => {
  const a = { ...base, id: "a", wants_count: 5 }; // 7500
  const b = {
    ...base,
    id: "b",
    wants_count: 1,
    start_price: 4000,
    floor_price: 2000,
  }; // 3000
  const c = {
    ...base,
    id: "c",
    wants_count: 5,
    start_price: 20000,
    floor_price: 10000,
  }; // 15000
  const d = { ...base, id: "d", wants_count: 0 }; // 7500（a と同じ値段）
  const lots = [a, b, c, d];
  const ids = (xs: Lot[]) => xs.map((x) => x.id);
  expect(ids(sortLots(lots, "standard", NOW))).toEqual(["a", "b", "c", "d"]);
  expect(ids(sortLots(lots, "popular", NOW))).toEqual(["a", "c", "b", "d"]);
  expect(ids(sortLots(lots, "cheap", NOW))).toEqual(["b", "a", "d", "c"]);
  expect(ids(sortLots(lots, "expensive", NOW))).toEqual(["c", "a", "d", "b"]);
  expect(ids(lots)).toEqual(["a", "b", "c", "d"]);
});

test("shownPrice：売約済みは売れた値段、ほかは今の値段（カードの表示と同じ）", () => {
  expect(shownPrice(base, NOW)).toBe(7500);
  expect(
    shownPrice(
      { ...base, buyer: "丸八", sold_price: 9000, sold_at: ago(1) },
      NOW,
    ),
  ).toBe(9000);
});

test("sortFish：消費者版は新しい順と人気順だけ", () => {
  const card = (id: string, min: number, wants: number): FishCard => ({
    id,
    seller: "s",
    species: "x",
    method: "m",
    portions: 1,
    lot_portions: [{ id: "p1", no: 1, sold_at: null }],
    origin: "o",
    landed_at: ago(100),
    description: null,
    photo_url: null,
    seller_boat: null,
    seller_method: null,
    seller_note: null,
    brand: null,
    seller_face_url: null,
    amount_kg: 2,
    created_at: ago(min),
    wants_count: wants,
    starts_at: ago(min),
    duration_sec: 900,
    sold_at: null,
  });
  const fish = [card("a", 30, 2), card("b", 20, 9), card("c", 10, 2)];
  expect(sortFish(fish, "new").map((f) => f.id)).toEqual(["c", "b", "a"]);
  expect(sortFish(fish, "popular").map((f) => f.id)).toEqual(["b", "c", "a"]);
});
