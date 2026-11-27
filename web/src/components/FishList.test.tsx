import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { FishCard } from "@/lib/auction";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/lots", () => ({
  fetchFishCards: vi.fn(),
  fetchWantedFish: vi.fn(),
}));
vi.mock("@/lib/realtime", () => ({ subscribeLotChanges: vi.fn() }));
vi.mock("@/lib/useNow", () => ({ useNow: vi.fn() }));

import { FishList } from "./FishList";
import { markWanted } from "@/lib/device";
import { fetchFishCards, fetchWantedFish } from "@/lib/lots";
import { useNow } from "@/lib/useNow";

// 開始 2026-11-27 09:00 JST・900 秒で終了（09:15）。窓は 09:45 まで（30 分）
const START = "2026-11-27T09:00:00+09:00";
const END_MS = new Date(START).getTime() + 900 * 1000;
const nowAt = (msAfterEnd: number) => new Date(END_MS + msAfterEnd);

const card = (o: Partial<FishCard>): FishCard => ({
  id: "11111111-1111-4111-8111-111111111111",
  seller: "輪島港 山田水産",
  species: "ノドグロ",
  method: "神経締め",
  origin: "石川県輪島",
  landed_at: "2026-11-27T05:30:00+09:00",
  description: null,
  portions: 1,
  lot_portions: [{ id: "p1", no: 1, sold_at: null }],
  amount_kg: 2.5,
  created_at: "2026-11-27T08:00:00+09:00",
  wants_count: 0,
  photo_url: null,
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  brand: null,
  seller_face_url: null,
  starts_at: START,
  duration_sec: 900,
  sold_at: null,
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
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 60 * 1000)); // 窓が閉じたあと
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

test("各カードに魚の量（kg）が出る。値段は出さない（#65）", async () => {
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({ id: "a", species: "ノドグロ", amount_kg: 2.5 }),
      card({ id: "b", species: "甘エビ", amount_kg: 40 }),
    ],
  });
  render(<FishList />);
  await screen.findByText("ノドグロ");
  const link = (name: string) =>
    screen.getByRole("link", { name: new RegExp(name) });
  expect(within(link("ノドグロ")).getByText("2.5 kg")).toBeTruthy();
  expect(within(link("甘エビ")).getByText("40 kg")).toBeTruthy();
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
        buyer_kind: "business",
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

test("売れ残って終了した魚には、30 分のあいだ「いま買える」と残り時間を出す。値段は出さない（#49）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0)); // 終了ちょうど
  render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.getAllByText("いま買える・あと 30:00")).toHaveLength(3);
  expect(document.body.textContent).not.toContain("¥");
});

test("「いま買える」は、窓の終わりの 1 ミリ秒前まで出て、30 分ちょうどで消える（#49）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(30 * 60 * 1000 - 1));
  const { unmount } = render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.getAllByText("いま買える・あと 00:01")).toHaveLength(3);
  unmount();

  vi.mocked(useNow).mockReturnValue(nowAt(30 * 60 * 1000));
  render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.queryByText(/いま買える/)).toBeNull();
});

test("競り中・待機中・売れた魚には「いま買える」を出さない（#49）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(-1)); // 終了の 1 ミリ秒前
  const { unmount } = render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.queryByText(/いま買える/)).toBeNull();
  unmount();

  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000));
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({
        id: "a",
        species: "ノドグロ",
        sold_at: "2026-11-27T09:10:00+09:00",
      }),
      card({ id: "b", species: "甘エビ" }),
    ],
  });
  render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.getAllByText(/いま買える/)).toHaveLength(1); // 甘エビだけ
});

test("「食べたい」を押した魚の欄にも、売れ残りの買える残り時間を出す（#49）", async () => {
  markWanted("a");
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000)); // 終了の 1 分後
  vi.mocked(fetchWantedFish).mockResolvedValue({
    lots: [
      {
        ...card({ id: "a", species: "ノドグロ" }),
        buyer: null,
        buyer_region: null,
        buyer_kind: "business",
      },
    ],
  });
  render(<FishList />);
  const section = await screen.findByRole("region", {
    name: "食べたい した魚",
  });
  expect(
    await within(section).findByText("いま買える・あと 29:00"),
  ).toBeTruthy();
});

test("プロフィールのある魚は、一覧に顔写真と「屋号（船名）」が出る。無い魚は今までどおり（#51）", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://abcdefgh.supabase.co");
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({
        id: "p",
        species: "ノドグロ",
        seller: "山田水産",
        seller_boat: "第三海幸丸",
        seller_face_url:
          "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/33333333-3333-4333-8333-333333333333.jpg",
      }),
      card({ id: "n", species: "甘エビ", seller: "加賀水産" }),
    ],
  });
  render(<FishList />);
  await screen.findByText("ノドグロ");
  const badges = screen.getAllByTestId("seller-badge");
  expect(badges).toHaveLength(1);
  expect(badges[0].textContent).toContain("山田水産（第三海幸丸）");
  expect(within(badges[0]).getByRole("img", { name: "山田水産の顔写真" })).toBeTruthy();
  expect(screen.queryByText(/加賀水産/)).toBeNull();
  vi.unstubAllEnvs();
});

test("カードに、水揚げからの経過時間が出て、時計が進むと変わる（#52）", async () => {
  // 水揚げ 05:30 JST → 画面の時計は 10:15 JST（4 時間 45 分）
  const { rerender } = render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.getAllByText("水揚げから 4 時間").length).toBe(3);
  vi.mocked(useNow).mockReturnValue(nowAt(2 * 60 * 60 * 1000));
  rerender(<FishList />);
  expect(screen.getAllByText("水揚げから 5 時間").length).toBe(3);
});

test("カードに、旬・人気のバッジが出る。付かない魚には出ない（#52）", async () => {
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({ id: "s", species: "サケ", wants_count: 0 }), // 11 月が旬
      card({ id: "p", species: "ノドグロ", wants_count: 5 }), // 人気だけ
      card({ id: "n", species: "ないさかな", wants_count: 0 }), // なし
    ],
  });
  render(<FishList />);
  await screen.findByText("サケ");
  const badgesOf = (species: string) =>
    within(screen.getByText(species).closest("a") as HTMLElement).queryByTestId(
      "fish-badges",
    );
  expect(badgesOf("サケ")?.textContent).toBe("旬");
  expect(badgesOf("ノドグロ")?.textContent).toBe("人気");
  expect(badgesOf("ないさかな")).toBeNull();
});

test("カードに、ブランドのバッジが出る。根拠の文は出さない。ブランドが無い魚には出ない（#62）", async () => {
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({ id: "b", species: "ズワイガニ", brand: "kano_gani" }),
      card({ id: "n", species: "ないさかな" }),
    ],
  });
  render(<FishList />);
  await screen.findByText("ズワイガニ");
  const badgesOf = (species: string) =>
    within(screen.getByText(species).closest("a") as HTMLElement).queryByTestId(
      "fish-badges",
    );
  expect(badgesOf("ズワイガニ")?.textContent).toBe("加能ガニ");
  expect(badgesOf("ないさかな")).toBeNull();
  expect(document.body.textContent).not.toContain("出品者が申告したブランド");
});
