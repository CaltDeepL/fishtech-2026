import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { Lot } from "@/lib/auction";
import { LotList } from "./LotList";

afterEach(cleanup);

const T0 = new Date("2026-11-15T03:00:00.000Z").getTime();
const at = (sec: number) => new Date(T0 + sec * 1000);
const NOW = at(0);

// 開始 5000 円 → 600 秒で下限 3000 円 → 900 秒で終了
function lot(overrides: Partial<Lot>): Lot {
  return {
    id: "x",
    species: "ノドグロ",
    amount_kg: 2.5,
    method: "神経締め",
    origin: "石川県",
    landed_at: new Date(2026, 10, 15, 5, 30).toISOString(),
    start_price: 5000,
    floor_price: 3000,
    starts_at: at(-300).toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    buyer: null,
    sold_price: null,
    sold_at: null,
    created_at: at(-400).toISOString(),
    ...overrides,
  };
}

const lots: Lot[] = [
  lot({ id: "a", species: "ノドグロ" }), // 競り中：4000 円、あと 10:00
  lot({
    id: "f",
    species: "ブリ",
    method: "活け締め", // a と本文の検索が重ならないようにする
    starts_at: at(-700).toISOString(),
  }), // 競り中：下限で止まる、あと 03:20
  lot({ id: "w", species: "アジ", starts_at: at(90).toISOString() }), // 待機中：あと 01:30
  lot({ id: "e", species: "カニ", starts_at: at(-1000).toISOString() }), // 終了
  lot({
    id: "s",
    species: "サバ",
    starts_at: at(-100).toISOString(),
    buyer: "x",
    sold_price: 4800,
    sold_at: at(-50).toISOString(),
  }), // 売約済み
];

const tab = (name: string) => screen.getByRole("tab", { name });

test("タブに件数が出て、初めは競り中のロットだけが見える", () => {
  render(<LotList lots={lots} now={NOW} />);
  expect(tab("競り中（2）")).toBeTruthy();
  expect(tab("待機中（1）")).toBeTruthy();
  expect(tab("終了（2）")).toBeTruthy();
  expect(screen.getByText("ノドグロ")).toBeTruthy();
  expect(screen.getByText("ブリ")).toBeTruthy();
  expect(screen.queryByText("アジ")).toBeNull();
  expect(screen.queryByText("カニ")).toBeNull();
});

test("競り中のカードに、今の値段・水揚げ時刻・終了までの時間が出る", () => {
  render(<LotList lots={lots} now={NOW} />);
  expect(screen.getByText("¥4,000")).toBeTruthy();
  expect(screen.getByText(/値下げ中・終了まで 10:00/)).toBeTruthy();
  expect(
    screen.getByText(/神経締め・石川県・水揚げ 11\/15 05:30/),
  ).toBeTruthy();
});

test("下限価格まで下がったら、下限の値段で止まっていると出る", () => {
  render(<LotList lots={lots} now={NOW} />);
  expect(screen.getByText("¥3,000")).toBeTruthy();
  expect(
    screen.getByText(/下限価格で止まっています・終了まで 03:20/),
  ).toBeTruthy();
});

test("待機中タブに、開始までの時間と開始価格が出る", () => {
  render(<LotList lots={lots} now={NOW} />);
  fireEvent.click(tab("待機中（1）"));
  expect(screen.getByText("アジ")).toBeTruthy();
  expect(screen.getByText("開始まで 01:30")).toBeTruthy();
  expect(screen.getByText("¥5,000")).toBeTruthy();
  expect(screen.queryByText("ノドグロ")).toBeNull();
});

test("終了タブに、終了したロットと売約済み（売約価格）が出る", () => {
  render(<LotList lots={lots} now={NOW} />);
  fireEvent.click(tab("終了（2）"));
  expect(screen.getByText("カニ")).toBeTruthy();
  expect(screen.getByText("終了")).toBeTruthy(); // タブとは別に、カードの「終了」
  expect(screen.getByText("サバ")).toBeTruthy();
  expect(screen.getByText("売約済み")).toBeTruthy();
  expect(screen.getByText("¥4,800")).toBeTruthy();
});

test("時間が進むと、競り中のロットが終了タブへ移る", () => {
  const { rerender } = render(<LotList lots={[lot({ id: "a" })]} now={NOW} />);
  expect(tab("競り中（1）")).toBeTruthy();
  rerender(<LotList lots={[lot({ id: "a" })]} now={at(600)} />); // 開始から 900 秒
  expect(tab("競り中（0）")).toBeTruthy();
  expect(tab("終了（1）")).toBeTruthy();
});

test("空のタブは「いまはありません」、読み込み中は「読み込み中…」", () => {
  const { rerender } = render(<LotList lots={[]} now={NOW} />);
  expect(screen.getByText("いまはありません")).toBeTruthy();
  rerender(<LotList lots={[]} now={NOW} loading />);
  expect(screen.getByText("読み込み中…")).toBeTruthy();
});

test("エラーは role=alert で出る", () => {
  render(<LotList lots={[]} now={NOW} error="一覧を読み込めませんでした" />);
  expect(screen.getByRole("alert").textContent).toContain(
    "一覧を読み込めませんでした",
  );
});
