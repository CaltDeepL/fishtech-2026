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

import App from "./App";
import { fetchLots, insertLot } from "@/lib/lots";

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
  buyer: null,
  sold_price: null,
  sold_at: null,
  created_at: new Date().toISOString(),
};

beforeEach(() => {
  vi.mocked(fetchLots).mockResolvedValue({ lots: [running] });
  vi.mocked(insertLot).mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("開くと一覧を取得し、競り中のロットが出る", async () => {
  render(<App />);
  expect(await screen.findByText("ノドグロ")).toBeTruthy();
  expect(screen.getByRole("tab", { name: "競り中（1）" })).toBeTruthy();
  expect(fetchLots).toHaveBeenCalledTimes(1);
});

test("一覧の取得に失敗しても、出ている一覧は消えず、エラーが出る", async () => {
  render(<App />);
  await screen.findByText("ノドグロ");
  vi.mocked(fetchLots).mockResolvedValue({
    lots: [],
    error: "一覧を読み込めませんでした",
  });
  fireEvent.click(screen.getByRole("button", { name: "更新" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "読み込めませんでした",
  );
  expect(screen.getByText("ノドグロ")).toBeTruthy();
});

test("出品に成功すると、一覧を取り直す", async () => {
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.change(screen.getByLabelText("出品者（屋号）"), {
    target: { value: "山田水産" },
  });
  fireEvent.change(screen.getByLabelText("魚種"), {
    target: { value: "アジ" },
  });
  fireEvent.change(screen.getByLabelText("量（kg）"), {
    target: { value: "1" },
  });
  fireEvent.change(screen.getByLabelText("開始価格（円）"), {
    target: { value: "800" },
  });
  fireEvent.change(screen.getByLabelText("下限価格（円）"), {
    target: { value: "500" },
  });
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(insertLot).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(fetchLots).toHaveBeenCalledTimes(2));
});
