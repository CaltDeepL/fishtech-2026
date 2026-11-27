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
  photo_url: null,
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  seller_face_url: null,
  seller_icon: null,
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchLots).mockResolvedValue({ lots: [running] });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("屋号が空のまま「買う」を押すと、購入せず、入力を促す", async () => {
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.click(screen.getByRole("button", { name: "ノドグロを買う" }));
  expect(await screen.findByText("屋号・店名を入力してください")).toBeTruthy();
  expect(buyLot).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(screen.getByLabelText(/屋号・店名/));
});

test("屋号を入れて買うと、購入し、結果を出し、屋号を覚え、一覧を取り直す", async () => {
  vi.mocked(buyLot).mockResolvedValue({ status: "bought", price: 4800 });
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.change(screen.getByLabelText(/屋号・店名/), {
    target: { value: "  山田鮮魚  " },
  });
  fireEvent.click(screen.getByRole("button", { name: "ノドグロを買う" }));
  expect(
    await screen.findByText("ノドグロを ¥4,800 で購入しました"),
  ).toBeTruthy();
  expect(buyLot).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ id: "a" }),
    "山田鮮魚", // 前後の空白は取る
    expect.any(Date),
    "関東", // 端末に覚えた地域が無いときの既定（豊洲）
  );
  expect(localStorage.getItem("fishtech:buyer")).toBe("山田鮮魚");
  await waitFor(() => expect(fetchLots).toHaveBeenCalledTimes(2));
});

test("届け先の地域を選んで買うと、その地域が購入に渡る（buyer_region に保存される。#48）", async () => {
  vi.mocked(buyLot).mockResolvedValue({ status: "bought", price: 4800 });
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.change(screen.getByLabelText(/屋号・店名/), {
    target: { value: "山田鮮魚" },
  });
  fireEvent.change(screen.getByLabelText(/届け先/), {
    target: { value: "九州" },
  });
  fireEvent.click(screen.getByRole("button", { name: "ノドグロを買う" }));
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
  vi.mocked(buyLot).mockResolvedValue({ status: "sold_out" });
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.change(screen.getByLabelText(/屋号・店名/), {
    target: { value: "山田鮮魚" },
  });
  fireEvent.click(screen.getByRole("button", { name: "ノドグロを買う" }));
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
  vi.mocked(buyLot).mockResolvedValue(result);
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.change(screen.getByLabelText(/屋号・店名/), {
    target: { value: "山田鮮魚" },
  });
  fireEvent.click(screen.getByRole("button", { name: "ノドグロを買う" }));
  await waitFor(() => expect(fetchLots).toHaveBeenCalledTimes(2));
});

test("覚えている屋号が、入力欄の初期値に入る", async () => {
  localStorage.setItem("fishtech:buyer", "山田鮮魚");
  render(<App />);
  await screen.findByText("ノドグロ");
  expect((screen.getByLabelText(/屋号・店名/) as HTMLInputElement).value).toBe(
    "山田鮮魚",
  );
});
