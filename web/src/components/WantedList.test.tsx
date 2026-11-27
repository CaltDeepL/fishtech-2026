import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { WantedFish } from "@/lib/auction";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/lots", () => ({ fetchWantedFish: vi.fn() }));
vi.mock("@/lib/realtime", () => ({ subscribeLotChanges: vi.fn() }));
vi.mock("@/lib/useNow", () => ({ useNow: vi.fn() }));

import { WantedList } from "./WantedList";
import { markWanted } from "@/lib/device";
import { fetchWantedFish } from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";
import { useNow } from "@/lib/useNow";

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
  portions: 1,
  lot_portions: [{ id: "p1", no: 1, sold_at: null }],
  photo_url: null,
  buyer: null,
  buyer_region: null,
  sold_at: null,
  starts_at: "2026-11-27T09:00:00+09:00",
  duration_sec: 900,
  ...o,
});

// fish() は 2026-11-27 09:00 JST 開始・900 秒（終了 09:15）。NOW は窓（〜09:45）が閉じたあと
const END_MS = new Date("2026-11-27T09:00:00+09:00").getTime() + 900 * 1000;
const nowAt = (msAfterEnd: number) => new Date(END_MS + msAfterEnd);
const NOW = nowAt(60 * 60 * 1000);

const unsubscribe = vi.fn();
let onChange: () => void = () => {};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(useNow).mockReturnValue(NOW);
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

test("「食べたい」を押した魚がなければ、見出しと案内だけを出し、取得も購読もしない", () => {
  render(<WantedList />);
  expect(
    screen.getByRole("group", { name: "「食べたい」を押した魚" }),
  ).toBeTruthy();
  expect(
    screen.getByText("「食べたい」を押した魚が、ここに出ます"),
  ).toBeTruthy();
  expect(fetchWantedFish).not.toHaveBeenCalled();
  expect(subscribeLotChanges).not.toHaveBeenCalled();
});

test("魚の情報が 7 日で消えることを案内する（ADR 0008）", async () => {
  render(<WantedList />);
  expect(screen.getByText(/7 日たつと消えます/)).toBeTruthy();
  cleanup();
  markWanted(A);
  vi.mocked(fetchWantedFish).mockResolvedValue({ lots: [fish({})] });
  render(<WantedList />);
  await screen.findByText("ノドグロ");
  expect(screen.getByText(/7 日たつと消えます/)).toBeTruthy();
});

test("押した魚が、期限で消えて 1 件も見つからなければ、そう伝える", async () => {
  markWanted(A);
  vi.mocked(fetchWantedFish).mockResolvedValue({ lots: [] });
  render(<WantedList />);
  expect(await screen.findByText("押した魚は、もう見つかりません")).toBeTruthy();
});

test("この端末で押した魚だけを取り、魚種・水揚げした港・まだ売れていないことを出す。値段は出さない", async () => {
  markWanted(A);
  markWanted(B);
  vi.mocked(fetchWantedFish).mockResolvedValue({
    lots: [fish({}), fish({ id: B, species: "甘エビ", origin: "石川県金沢" })],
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

test("売れ残って終了したあとの 30 分は「いま買える・あと mm:ss」を出す。窓の前後・売れた魚には出さない（#49）", async () => {
  markWanted(A);
  const cases: [string, Date, Partial<WantedFish>, string | null][] = [
    ["終了の 1 ミリ秒前（競り中）", nowAt(-1), {}, null],
    ["終了ちょうど", nowAt(0), {}, "いま買える・あと 30:00"],
    [
      "30 分の 1 ミリ秒前",
      nowAt(30 * 60 * 1000 - 1),
      {},
      "いま買える・あと 00:01",
    ],
    ["30 分ちょうど", nowAt(30 * 60 * 1000), {}, null],
    [
      "窓の中でも売れた魚",
      nowAt(60 * 1000),
      { buyer: "銀座の寿司店", sold_at: "2026-11-27T09:10:00+09:00" },
      null,
    ],
  ];
  for (const [label, now, o, expected] of cases) {
    vi.mocked(fetchWantedFish).mockResolvedValue({ lots: [fish(o)] });
    vi.mocked(useNow).mockReturnValue(now);
    const { unmount } = render(<WantedList />);
    await screen.findByText("ノドグロ");
    if (expected === null) {
      expect(screen.queryByText(/いま買える/), label).toBeNull();
    } else {
      expect(screen.getByText(expected), label).toBeTruthy();
    }
    expect(document.body.textContent).not.toContain("¥");
    unmount();
  }
});
