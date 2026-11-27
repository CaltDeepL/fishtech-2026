import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { Lot } from "@/lib/auction";
import { SupplyDemandBoard } from "./SupplyDemandBoard";

afterEach(cleanup);

const T0 = new Date("2026-11-15T03:00:00.000Z").getTime();
const at = (sec: number) => new Date(T0 + sec * 1000);
const NOW = at(0);

// 開始 5000 円 → 600 秒で下限 3000 円 → 900 秒で終了。既定は競り中（300 秒前に開始）＝ 4000 円
function lot(overrides: Partial<Lot>): Lot {
  return {
    id: "x",
    seller: "山田水産",
    species: "ノドグロ",
    amount_kg: 2.5,
    method: "神経締め",
    origin: "石川県",
    landed_at: at(-3600).toISOString(),
    start_price: 5000,
    floor_price: 3000,
    starts_at: at(-300).toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    description: null,
    buyer: null,
    buyer_region: null,
    buyer_kind: "business",
    sold_price: null,
    sold_at: null,
    created_at: at(-400).toISOString(),
    wants_count: 0,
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
    ...overrides,
  };
}

function board(species: string, lots: Lot[], month = 7) {
  render(
    <SupplyDemandBoard species={species} month={month} lots={lots} now={NOW} />,
  );
  return screen.queryByRole("region", { name: "需給ボード" });
}

test("魚種が空なら何も出さない", () => {
  expect(board("", [lot({})])).toBeNull();
});

test("需要・供給・過去の水揚げが出る", () => {
  const region = board("ノドグロ", [
    lot({ id: "a", wants_count: 3 }),
    lot({ id: "b", wants_count: 2, amount_kg: 1.5, starts_at: at(-600).toISOString() }), // 下限 3000 円
  ])!;
  const w = within(region);
  expect(w.getByText("5 件")).toBeTruthy(); // 食べたい 3 + 2
  expect(w.getByText(/出品中 2 件/)).toBeTruthy();
  expect(w.getByText(/合計 4 kg/)).toBeTruthy();
  expect(w.getByText(/¥3,000〜¥4,000/)).toBeTruthy();
  // ノドグロの 7 月：6,664 円/kg、合計 15,307.4 kg（2022〜2025 年、4 年分）
  expect(w.getByText(/7 月の過去の水揚げ/)).toBeTruthy();
  expect(w.getByText(/¥6,664/)).toBeTruthy();
  expect(w.getByText(/15,307\.4 kg/)).toBeTruthy();
  expect(w.getByText(/2022〜2025 年/)).toBeTruthy();
  expect(w.getByText(/4 年分/)).toBeTruthy();
});

test("値段が 1 つだけなら範囲にしない", () => {
  const region = board("ノドグロ", [lot({})])!; // 4000 円
  expect(within(region).getByText(/¥4,000/)).toBeTruthy();
  expect(within(region).queryByText(/〜¥/)).toBeNull();
});

test("出品中が無ければ、その旨を出す", () => {
  const region = board("ノドグロ", [lot({ species: "ブリ" })])!;
  expect(within(region).getByText("いま出品中はありません")).toBeTruthy();
  expect(within(region).getByText("0 件")).toBeTruthy(); // 食べたい
});

test("表記ゆれ（アカムツ）でも過去の水揚げが出る", () => {
  const region = board("アカムツ", [])!;
  expect(within(region).getByText(/¥6,664/)).toBeTruthy();
});

test("過去の水揚げデータが無い魚種は、その旨を出す", () => {
  const region = board("存在しない魚", [])!;
  expect(
    within(region).getByText(/存在しない魚の 7 月は、過去の水揚げデータがありません/),
  ).toBeTruthy();
  expect(within(region).queryByText(/\/kg/)).toBeNull();
});

test("その月のデータが無いときも、その旨を出す", () => {
  // ガザミは 9・10 月だけ
  const region = board("ガザミ", [], 3)!;
  expect(
    within(region).getByText(/ガザミの 3 月は、過去の水揚げデータがありません/),
  ).toBeTruthy();
});

test("数えた範囲（直近 50 件）を注記する", () => {
  const region = board("ノドグロ", [])!;
  expect(within(region).getByText(/直近 50 件/)).toBeTruthy();
});
