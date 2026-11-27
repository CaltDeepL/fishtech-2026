import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Lot, PortionState } from "@/lib/auction";

vi.mock("@/lib/supabase", () => ({ supabase: {} })); // 接続先がある状態
vi.mock("@/lib/lots", () => ({
  fetchLots: vi.fn(),
  insertLot: vi.fn(),
  buyLot: vi.fn(),
  fetchLot: vi.fn(),
  fetchFishCards: vi.fn(),
  addWant: vi.fn(),
}));
vi.mock("@/lib/realtime", () => ({ subscribeLotChanges: vi.fn() }));

import { Root } from "./Root";
import {
  buyLot,
  fetchFishCards,
  fetchLot,
  fetchLots,
  insertLot,
} from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";

const ID = "11111111-1111-4111-8111-111111111111";

const lot: Lot & PortionState = {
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
  vi.mocked(fetchLots).mockResolvedValue({ lots: [lot] });
  vi.mocked(fetchLot).mockResolvedValue({ lot });
  vi.mocked(fetchFishCards).mockResolvedValue({ lots: [lot] });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("何も無ければ入口。業者版・消費者版へのリンクと、登録・ログインの説明が出る", () => {
  render(<Root search="" />);
  expect(
    screen.getByRole("link", { name: /業者版/ }).getAttribute("href"),
  ).toBe("/?view=business");
  expect(
    screen.getByRole("link", { name: /消費者版/ }).getAttribute("href"),
  ).toBe("/?view=consumer");
  expect(
    screen.getByText(/事業者として登録し、ログインして使います/),
  ).toBeTruthy();
  expect(screen.getByText(/会員登録し、ログインして使います/)).toBeTruthy();
  expect(fetchLots).not.toHaveBeenCalled(); // 入口では何も取得しない
  expect(fetchFishCards).not.toHaveBeenCalled();
});

test("?view=consumer なら消費者版の魚の一覧。値段・購入の部品は無く、魚のページへのリンクが出る", async () => {
  render(<Root search="?view=consumer" />);
  const link = await screen.findByRole("link", { name: /ノドグロ/ });
  expect(link.getAttribute("href")).toBe(
    `${window.location.origin}/?lot=${ID}`,
  );
  expect(document.body.textContent).not.toContain("¥");
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
  expect(fetchLots).not.toHaveBeenCalled(); // 値段の入った一覧は取らない
  expect(
    screen.getByRole("complementary", { name: "体験版のお知らせ" }).textContent,
  ).toContain("会員登録し、ログインして使います");
  expect(screen.getByRole("link", { name: "業者版へ" })).toBeTruthy();
});

test("?view=business なら業者版（出品フォームと「買う」）。体験版のお知らせと消費者版への切り替えが出る", async () => {
  render(<Root search="?view=business" />);
  expect(
    await screen.findByRole("button", { name: "ノドグロを買う" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "出品" })); // 下のタブ
  expect(screen.getByRole("button", { name: "出品する" })).toBeTruthy();
  expect(
    screen.getByRole("complementary", { name: "体験版のお知らせ" }).textContent,
  ).toContain("事業者として登録し、ログインして使います");
  expect(screen.getByRole("link", { name: "消費者版へ" })).toBeTruthy();
});

test("?lot=<id> なら消費者版。購入・出品の部品も、一覧の取得も無い", async () => {
  render(<Root search={`?lot=${ID}`} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "出品する" })).toBeNull();
  expect(screen.queryByLabelText(/魚種/)).toBeNull(); // 隠れた出品フォームも無い
  expect(screen.queryByLabelText(/屋号・店名/)).toBeNull();
  expect(fetchLots).not.toHaveBeenCalled();
  expect(buyLot).not.toHaveBeenCalled();
  expect(insertLot).not.toHaveBeenCalled();
  // 業者版の購読は張らない。魚のページ自身が、小分けの残りを取り直すために 1 本だけ張る（#66）
  expect(subscribeLotChanges).toHaveBeenCalledTimes(1);
});

test("設定画面への入口が、消費者版（一覧・魚のページ）と業者版にある（#64）", async () => {
  const consumer = render(<Root search="?view=consumer" />);
  await screen.findByRole("link", { name: /ノドグロ/ });
  expect(screen.getByRole("link", { name: "設定" }).getAttribute("href")).toBe(
    "/?view=consumer-settings",
  );
  consumer.unmount();

  const fish = render(<Root search={`?lot=${ID}`} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(screen.getByRole("link", { name: "設定" }).getAttribute("href")).toBe(
    "/?view=consumer-settings",
  );
  fish.unmount();

  render(<Root search="?view=business" />);
  await screen.findByRole("button", { name: "ノドグロを買う" });
  expect(screen.getByRole("link", { name: "設定" }).getAttribute("href")).toBe(
    "/?view=business-settings",
  );
});

test("?view=consumer-settings / business-settings なら設定画面。一覧の取得も購読もしない（#64）", () => {
  const consumer = render(<Root search="?view=consumer-settings" />);
  expect(screen.getByRole("heading", { name: "設定" })).toBeTruthy();
  expect(screen.getByLabelText("名前（ニックネーム）")).toBeTruthy();
  consumer.unmount();

  render(<Root search="?view=business-settings" />);
  expect(screen.getByRole("heading", { name: "設定" })).toBeTruthy();
  expect(screen.getByLabelText("屋号・店名")).toBeTruthy();
  expect(fetchLots).not.toHaveBeenCalled();
  expect(fetchFishCards).not.toHaveBeenCalled();
  expect(subscribeLotChanges).not.toHaveBeenCalled();
});

test("?lot= が不正でも、業者版に落とさず「見つかりません」を出す", async () => {
  render(<Root search="?lot=abc" />);
  expect(await screen.findByText("魚が見つかりません")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "出品する" })).toBeNull();
  expect(fetchLots).not.toHaveBeenCalled();
});
