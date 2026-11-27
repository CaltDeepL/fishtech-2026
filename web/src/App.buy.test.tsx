import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Lot } from "@/lib/auction";

vi.mock("@/lib/supabase", () => ({ supabase: {} })); // 接続先がある状態
vi.mock("@/lib/lots", () => ({
  fetchLots: vi.fn(),
  insertLot: vi.fn(),
  buyLot: vi.fn(),
}));
vi.mock("@/lib/realtime", () => ({ subscribeLotChanges: vi.fn() }));

import App from "./App";
import { buyLot, fetchLots } from "@/lib/lots";

const running: Lot = {
  id: "a",
  seller: "山田水産",
  species: "ノドグロ",
  amount_kg: 2.5,
  method: "神経締め",
  origin: "石川県",
  landed_at: new Date().toISOString(),
  start_price: 5000,
  floor_price: 3000,
  starts_at: new Date(Date.now() - 60_000).toISOString(),
  duration_sec: 900,
  decline_sec: 600,
  description: null,
  buyer: null,
  buyer_kind: "business",
  buyer_region: null,
  sold_price: null,
  sold_at: null,
  created_at: new Date().toISOString(),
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
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchLots).mockResolvedValue({ lots: [running] });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const buyButton = () => screen.getByRole("button", { name: "ノドグロを買う" });

test("設定の屋号が空のまま「買う」を押すと、購入せず、設定で入れるよう伝える（#72）", async () => {
  render(<App />);
  await screen.findByText("ノドグロ");
  expect(
    screen.getByRole("link", { name: "設定で入れる" }).getAttribute("href"),
  ).toBe("/?view=business-settings");
  fireEvent.click(buyButton());
  expect(await screen.findByText(/設定画面で入れてください/)).toBeTruthy();
  expect(buyLot).not.toHaveBeenCalled();
});

test("せり一覧には屋号・地域の入力欄が無く、設定の値を 1 行で見せる（#72）", async () => {
  localStorage.setItem("fishtech:buyer", "山田鮮魚");
  localStorage.setItem("fishtech:region", "九州");
  render(<App />);
  await screen.findByText("ノドグロ");
  expect(screen.queryByLabelText(/屋号・店名/)).toBeNull();
  expect(screen.queryByLabelText(/届け先/)).toBeNull();
  expect(screen.getByText("購入者：山田鮮魚／届け先：九州")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "設定で変える" }).getAttribute("href"),
  ).toBe("/?view=business-settings");
});

test("設定の屋号で買うと、購入し、結果を出し、一覧を取り直す。設定の値は書き換えない", async () => {
  localStorage.setItem("fishtech:buyer", "  山田鮮魚  ");
  vi.mocked(buyLot).mockResolvedValue({ status: "bought", price: 4800, count: 1 });
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.click(buyButton());
  expect(
    await screen.findByText("ノドグロを ¥4,800 で購入しました"),
  ).toBeTruthy();
  expect(buyLot).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ id: "a" }),
    "山田鮮魚", // 前後の空白は取る
    expect.any(Date),
    "関東", // 設定していないときの既定（豊洲）
  );
  expect(localStorage.getItem("fishtech:buyer")).toBe("  山田鮮魚  ");
  await waitFor(() => expect(fetchLots).toHaveBeenCalledTimes(2));
});

test("設定の届け先の地域が、購入に渡る（buyer_region に保存される。#48・#72）", async () => {
  localStorage.setItem("fishtech:buyer", "山田鮮魚");
  localStorage.setItem("fishtech:region", "九州");
  vi.mocked(buyLot).mockResolvedValue({ status: "bought", price: 4800, count: 1 });
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.click(buyButton());
  await screen.findByText(/購入しました/);
  expect(buyLot).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ id: "a" }),
    "山田鮮魚",
    expect.any(Date),
    "九州",
  );
});

test("売り切れのときは「売り切れです」と出し、一覧を取り直す", async () => {
  localStorage.setItem("fishtech:buyer", "山田鮮魚");
  vi.mocked(buyLot).mockResolvedValue({ status: "sold_out" });
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.click(buyButton());
  expect(await screen.findByText("ノドグロは売り切れです")).toBeTruthy();
  await waitFor(() => expect(fetchLots).toHaveBeenCalledTimes(2));
});

test.each([
  ["受付時間外", { status: "closed" as const }],
  [
    "通信失敗",
    { status: "error" as const, error: "通信に失敗しました。確かめてください" },
  ],
])("買えなかったとき（%s）も、一覧を取り直す", async (_name, result) => {
  localStorage.setItem("fishtech:buyer", "山田鮮魚");
  vi.mocked(buyLot).mockResolvedValue(result);
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.click(buyButton());
  await waitFor(() => expect(fetchLots).toHaveBeenCalledTimes(2));
});
