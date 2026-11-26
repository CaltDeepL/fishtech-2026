import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { WantedFish } from "@/lib/auction";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/lots", () => ({ fetchWantedFish: vi.fn() }));
vi.mock("@/lib/realtime", () => ({ subscribeLotChanges: vi.fn() }));

import { WantedList } from "./WantedList";
import { markWanted } from "@/lib/device";
import { fetchWantedFish } from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const fish = (o: Partial<WantedFish>): WantedFish => ({
  id: A,
  seller: "輪島港 山田水産",
  species: "ノドグロ",
  method: "神経締め",
  origin: "石川県輪島",
  landed_at: "2026-11-27T05:30:00+09:00",
  description: null,
  photo_url: null,
  buyer: null,
  buyer_region: null,
  buyer_kind: "business",
  sold_at: null,
  ...o,
});

const unsubscribe = vi.fn();
let onChange: () => void = () => {};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(subscribeLotChanges).mockImplementation((_client, cb) => {
    onChange = cb;
    return unsubscribe;
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
});

test("「食べたい」を押した魚がなければ、何も出さず、取得も購読もしない", () => {
  const { container } = render(<WantedList />);
  expect(container.innerHTML).toBe("");
  expect(fetchWantedFish).not.toHaveBeenCalled();
  expect(subscribeLotChanges).not.toHaveBeenCalled();
});

test("この端末で押した魚だけを取り、魚種・水揚げした港・まだ売れていないことを出す。値段は出さない", async () => {
  markWanted(A);
  markWanted(B);
  vi.mocked(fetchWantedFish).mockResolvedValue({
    lots: [
      fish({}),
      fish({ id: B, species: "甘エビ", origin: "石川県金沢" }),
    ],
  });
  render(<WantedList />);
  await screen.findByText("ノドグロ");
  expect(fetchWantedFish).toHaveBeenCalledWith(expect.anything(), [A, B]);
  expect(screen.getByText(/石川県輪島/)).toBeTruthy();
  expect(screen.getByText(/石川県金沢/)).toBeTruthy();
  expect(screen.getAllByText("まだ売れていません")).toHaveLength(2);
  expect(document.body.textContent).not.toContain("¥");
});

test("売れた魚には「地域の屋号に届きます」が出る", async () => {
  markWanted(A);
  vi.mocked(fetchWantedFish).mockResolvedValue({
    lots: [
      fish({
        buyer: "銀座の寿司店",
        buyer_region: "関東",
        buyer_kind: "business",
        sold_at: "2026-11-27T09:00:00+09:00",
      }),
    ],
  });
  render(<WantedList />);
  expect(await screen.findByText("関東の銀座の寿司店に届きます")).toBeTruthy();
  expect(screen.queryByText("まだ売れていません")).toBeNull();
});

test("変更の合図が来ると取り直し、売れたら表示が変わる（リアルタイム）", async () => {
  markWanted(A);
  vi.mocked(fetchWantedFish)
    .mockResolvedValueOnce({ lots: [fish({})] })
    .mockResolvedValueOnce({
      lots: [
        fish({
          buyer: "銀座の寿司店",
          buyer_region: "関東",
          buyer_kind: "business",
          sold_at: "2026-11-27T09:00:00+09:00",
        }),
      ],
    });
  render(<WantedList />);
  await screen.findByText("まだ売れていません");
  expect(subscribeLotChanges).toHaveBeenCalledTimes(1);

  await act(async () => onChange());
  expect(await screen.findByText("関東の銀座の寿司店に届きます")).toBeTruthy();
  expect(screen.queryByText("まだ売れていません")).toBeNull();
  expect(fetchWantedFish).toHaveBeenCalledTimes(2);
});

test("取り直しに失敗しても、出ている一覧は消さない", async () => {
  markWanted(A);
  vi.mocked(fetchWantedFish)
    .mockResolvedValueOnce({ lots: [fish({})] })
    .mockResolvedValueOnce({ lots: [], error: "通信に失敗しました。" });
  render(<WantedList />);
  await screen.findByText("ノドグロ");
  await act(async () => onChange());
  expect(screen.getByText("ノドグロ")).toBeTruthy();
});

test("最初の取得に失敗したら、エラーを出す", async () => {
  markWanted(A);
  vi.mocked(fetchWantedFish).mockResolvedValue({
    lots: [],
    error: "一覧を読み込めませんでした。もう一度試してください",
  });
  render(<WantedList />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "読み込めませんでした",
  );
});

test("画面を離れると購読を解除する", async () => {
  markWanted(A);
  vi.mocked(fetchWantedFish).mockResolvedValue({ lots: [fish({})] });
  const { unmount } = render(<WantedList />);
  await screen.findByText("ノドグロ");
  unmount();
  expect(unsubscribe).toHaveBeenCalled();
});
