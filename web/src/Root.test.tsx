import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Lot } from "@/lib/auction";

vi.mock("@/lib/supabase", () => ({ supabase: {} })); // 接続先がある状態
vi.mock("@/lib/lots", () => ({
  fetchLots: vi.fn(),
  insertLot: vi.fn(),
  buyLot: vi.fn(),
  fetchLot: vi.fn(),
  addWant: vi.fn(),
}));
vi.mock("@/lib/realtime", () => ({ subscribeLotChanges: vi.fn() }));

import { Root } from "./Root";
import { buyLot, fetchLot, fetchLots, insertLot } from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";

const ID = "11111111-1111-4111-8111-111111111111";

const lot: Lot = {
  id: ID,
  seller: "山田水産",
  species: "ノドグロ",
  amount_kg: 2.5,
  method: "神経締め",
  origin: "石川県",
  landed_at: new Date().toISOString(),
  start_price: 5000,
  floor_price: 3000,
  starts_at: new Date(Date.now() - 60_000).toISOString(), // 競り中
  duration_sec: 900,
  decline_sec: 600,
  description: null,
  buyer: null,
  sold_price: null,
  sold_at: null,
  created_at: new Date().toISOString(),
  wants_count: 0,
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchLots).mockResolvedValue({ lots: [lot] });
  vi.mocked(fetchLot).mockResolvedValue({ lot });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("?lot= が無ければ業者版（出品フォームと「買う」）", async () => {
  render(<Root search="" />);
  expect(
    await screen.findByRole("button", { name: "ノドグロを買う" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "出品" })); // 下のタブ
  expect(screen.getByRole("button", { name: "出品する" })).toBeTruthy();
});

test("?lot=<id> なら消費者版。購入・出品の部品も、一覧の取得も無い", async () => {
  render(<Root search={`?lot=${ID}`} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "出品する" })).toBeNull();
  expect(screen.queryByLabelText("魚種")).toBeNull(); // 隠れた出品フォームも無い
  expect(screen.queryByLabelText(/屋号・店名/)).toBeNull();
  expect(fetchLots).not.toHaveBeenCalled();
  expect(buyLot).not.toHaveBeenCalled();
  expect(insertLot).not.toHaveBeenCalled();
  expect(subscribeLotChanges).not.toHaveBeenCalled(); // 業者版の購読も張らない
});

test("?lot= が不正でも、業者版に落とさず「見つかりません」を出す", async () => {
  render(<Root search="?lot=abc" />);
  expect(await screen.findByText("魚が見つかりません")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "出品する" })).toBeNull();
  expect(fetchLots).not.toHaveBeenCalled();
});
