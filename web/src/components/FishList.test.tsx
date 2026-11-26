import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { FishCard } from "@/lib/auction";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/lots", () => ({
  fetchFishCards: vi.fn(),
  fetchWantedFish: vi.fn(),
}));
vi.mock("@/lib/realtime", () => ({ subscribeLotChanges: vi.fn() }));

import { FishList } from "./FishList";
import { markWanted } from "@/lib/device";
import { fetchFishCards, fetchWantedFish } from "@/lib/lots";

const card = (o: Partial<FishCard>): FishCard => ({
  id: "11111111-1111-4111-8111-111111111111",
  seller: "輪島港 山田水産",
  species: "ノドグロ",
  method: "神経締め",
  origin: "石川県輪島",
  landed_at: "2026-11-27T05:30:00+09:00",
  description: null,
  created_at: "2026-11-27T08:00:00+09:00",
  wants_count: 0,
  photo_url: null,
  ...o,
});

const fish = [
  card({
    id: "a",
    species: "ノドグロ",
    wants_count: 2,
    created_at: "2026-11-27T08:00:00+09:00",
  }),
  card({
    id: "b",
    species: "甘エビ",
    method: "活け",
    origin: "石川県金沢",
    wants_count: 7,
    created_at: "2026-11-27T07:00:00+09:00",
  }),
  card({
    id: "c",
    species: "アカガレイ",
    method: "野締め",
    wants_count: 0,
    created_at: "2026-11-27T09:00:00+09:00",
  }),
];

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchFishCards).mockResolvedValue({ lots: fish });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const names = () =>
  screen
    .getAllByRole("link")
    .filter((a) => a.getAttribute("href")?.includes("?lot="))
    .map((a) => a.querySelector("span")?.textContent);

test("初めは新しい順で、食べたいの数が出る。値段は出さない", async () => {
  render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(names()).toEqual(["アカガレイ", "ノドグロ", "甘エビ"]);
  expect(screen.getByText("食べたい 7")).toBeTruthy();
  expect(document.body.textContent).not.toContain("¥");
});

test("人気順にすると、食べたいの多い順に並ぶ", async () => {
  render(<FishList />);
  await screen.findByText("ノドグロ");
  fireEvent.change(screen.getByRole("combobox", { name: "並べ替え" }), {
    target: { value: "popular" },
  });
  expect(names()).toEqual(["甘エビ", "ノドグロ", "アカガレイ"]);
  // 消費者版の並べ替えに値段は無い
  expect(screen.queryByRole("option", { name: /値段/ })).toBeNull();
});

test("検索で絞り込める（産地・締め方・ひらがなでも）。無ければその旨を出す", async () => {
  render(<FishList />);
  await screen.findByText("ノドグロ");
  const box = screen.getByRole("searchbox", { name: "魚を検索" });
  fireEvent.change(box, { target: { value: "金沢" } });
  expect(names()).toEqual(["甘エビ"]);
  expect(screen.getByText("該当 1 件")).toBeTruthy();
  fireEvent.change(box, { target: { value: "のどぐろ" } });
  expect(names()).toEqual(["ノドグロ"]);
  fireEvent.change(box, { target: { value: "マグロ" } });
  expect(screen.getByText("条件に合う魚はありません")).toBeTruthy();
});

test("写真のある魚は一覧に写真が出る。無い魚は今までどおり（#47）", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://abcdefgh.supabase.co");
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({
        id: "p",
        species: "ノドグロ",
        photo_url:
          "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/22222222-2222-4222-8222-222222222222.jpg",
      }),
      card({ id: "n", species: "甘エビ", photo_url: null }),
    ],
  });
  render(<FishList />);
  expect(await screen.findByRole("img", { name: "ノドグロ" })).toBeTruthy();
  expect(screen.queryByRole("img", { name: "甘エビ" })).toBeNull();
  vi.unstubAllEnvs();
});

test("「食べたい」を押した魚があれば、一覧の上にその魚と売れ先を出す（#48）", async () => {
  markWanted("a");
  vi.mocked(fetchWantedFish).mockResolvedValue({
    lots: [
      {
        ...card({ id: "a", species: "ノドグロ" }),
        buyer: "銀座の寿司店",
        buyer_region: "関東",
        sold_at: "2026-11-27T09:00:00+09:00",
      },
    ],
  });
  render(<FishList />);
  expect(await screen.findByText("関東の銀座の寿司店に届きます")).toBeTruthy();
  expect(screen.getByRole("region", { name: "食べたい した魚" })).toBeTruthy();
});

test("押した魚が無いときは、その欄を出さない", async () => {
  render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.queryByRole("region", { name: "食べたい した魚" })).toBeNull();
  expect(fetchWantedFish).not.toHaveBeenCalled();
});
