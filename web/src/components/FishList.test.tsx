import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { act, waitFor } from "@testing-library/react";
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
import { subscribeLotChanges } from "@/lib/realtime";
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

// 売れ残りのプルダウン（UnsoldOfferMenu）。閉じた状態が既定で、開くまで中身を DOM に出さない
const MENU = "売れ残りで買える魚";
const menuTrigger = () => screen.getByRole("button", { name: new RegExp(MENU) });

test("売れ残りで買える魚があれば、一覧の上にプルダウンを出す。初めは閉じていて、中身は出ない", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000)); // 終了の 1 分後（3 件とも窓の中）
  render(<FishList />);
  await screen.findByText("ノドグロ");
  const trigger = menuTrigger();
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(trigger.textContent).toContain("3 件");
  expect(screen.queryByText("あと 29:00")).toBeNull(); // 閉じている間は、中身が DOM に無い（カードの印は「いま買える・あと 29:00」）
  expect(names()).toEqual(["アカガレイ", "ノドグロ", "甘エビ"]); // 一覧のカードは今までどおり 3 枚（重複して外さない）
});

test("プルダウンを開くと、買える魚が終わりの近い順に並び、魚のページへのリンクと残り時間が出る。値段は出さない", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000));
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({ id: "a", species: "ノドグロ" }),
      card({
        id: "b",
        species: "甘エビ",
        starts_at: "2026-11-27T08:50:00+09:00", // 10 分早く終わる（終わりが近い）
      }),
    ],
  });
  render(<FishList />);
  await screen.findByText("ノドグロ");
  fireEvent.click(menuTrigger());
  expect(menuTrigger().getAttribute("aria-expanded")).toBe("true");
  const panel = screen.getByText("あと 19:00").closest("ul") as HTMLElement;
  const links = within(panel).getAllByRole("link");
  expect(links.map((a) => a.querySelector("span")?.textContent)).toEqual([
    "甘エビ",
    "ノドグロ",
  ]);
  expect(links[0].getAttribute("href")).toContain("?lot=b");
  expect(within(panel).getByText("あと 29:00")).toBeTruthy();
  expect(document.body.textContent).not.toContain("¥");
});

test("プルダウンには、小分けなら 1 つの量と残りを添える。分けない魚には添えない", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000));
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({
        id: "a",
        species: "ノドグロ",
        amount_kg: 2,
        portions: 4,
        lot_portions: [
          { id: "p1", no: 1, sold_at: START },
          { id: "p2", no: 2, sold_at: null },
          { id: "p3", no: 3, sold_at: null },
          { id: "p4", no: 4, sold_at: null },
        ],
      }),
      card({ id: "b", species: "甘エビ" }),
    ],
  });
  render(<FishList />);
  await screen.findAllByText("ノドグロ");
  fireEvent.click(menuTrigger());
  const panel = screen.getAllByText("あと 29:00")[0].closest("ul") as HTMLElement;
  expect(within(panel).getByText("1 つ 500g")).toBeTruthy();
  expect(within(panel).getByText("残り 3 / 4")).toBeTruthy();
  expect(within(panel).getAllByText(/残り/)).toHaveLength(1); // 分けない魚には出ない
});

test("窓の前後・競り中・売れた魚・小分けが全部売れた魚はプルダウンに出さない。1 件も無ければプルダウン自体を出さない", async () => {
  // 窓が閉じたあと（beforeEach の既定）：1 件も無い
  const { unmount } = render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.queryByRole("button", { name: new RegExp(MENU) })).toBeNull();
  unmount();

  // 競り中・売れた魚・全部売れた魚：出ない。窓の中の 1 件だけ出る
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000));
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({ id: "ok", species: "ノドグロ" }),
      card({ id: "sold", species: "甘エビ", sold_at: START, buyer: "x" } as Partial<FishCard>),
      card({
        id: "all",
        species: "アカガレイ",
        portions: 2,
        lot_portions: [
          { id: "p1", no: 1, sold_at: START },
          { id: "p2", no: 2, sold_at: START },
        ],
      }),
      card({ id: "live", species: "カニ", starts_at: "2026-11-27T09:10:00+09:00" }), // 終了 09:25（まだ競り中）
    ],
  });
  render(<FishList />);
  await screen.findAllByText("ノドグロ");
  expect(menuTrigger().textContent).toContain("1 件");
});

test("時計が進んで窓が閉じると、プルダウンから消える。窓の終わりちょうどで消える", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(30 * 60 * 1000 - 1));
  const { rerender } = render(<FishList />);
  await screen.findByText("ノドグロ");
  fireEvent.click(menuTrigger());
  expect(screen.getAllByText("あと 00:01").length).toBeGreaterThan(0);
  vi.mocked(useNow).mockReturnValue(nowAt(30 * 60 * 1000)); // 30 分ちょうど
  rerender(<FishList />);
  expect(screen.queryByRole("button", { name: new RegExp(MENU) })).toBeNull();
  expect(screen.queryByText("あと 00:01")).toBeNull();
});

test("検索で絞り込んでも、プルダウンの中身は変わらない", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000));
  render(<FishList />);
  await screen.findByText("ノドグロ");
  fireEvent.change(screen.getByLabelText("魚を検索"), {
    target: { value: "甘エビ" },
  });
  expect(menuTrigger().textContent).toContain("3 件");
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

// ── 小分け（#66）──────────────────────────────────────────
const rowsOf = (...sold: boolean[]) =>
  sold.map((x, i) => ({
    id: `p${i + 1}`,
    no: i + 1,
    sold_at: x ? "2026-11-27T09:20:00+09:00" : null,
  }));

test("小分けのロットは、「いま買える」に、1 つの量と残り n / m を添える。分けないロットには添えない（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({
        id: "a",
        species: "ノドグロ",
        amount_kg: 2.5,
        portions: 4,
        lot_portions: rowsOf(true, true, false, false),
      }),
      card({ id: "b", species: "甘エビ", amount_kg: 40 }), // 分けない
    ],
  });
  render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.getAllByText("いま買える・あと 30:00")).toHaveLength(2);
  expect(screen.getAllByText(/・残り/)).toHaveLength(1); // プルダウンの見出し「売れ残り…」とは区別する
  expect(screen.getByText("1 つ 625g・残り 2 / 4")).toBeTruthy();
});

test("小分けが全部売れた魚には「いま買える」も残りも出さない。残りが減った分だけ表示が変わる（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchFishCards).mockResolvedValue({
    lots: [
      card({
        id: "a",
        species: "ノドグロ",
        amount_kg: 2,
        portions: 2,
        lot_portions: rowsOf(true, true),
      }),
    ],
  });
  render(<FishList />);
  await screen.findByText("ノドグロ");
  expect(screen.queryByText(/いま買える/)).toBeNull();
  expect(screen.queryByText(/残り/)).toBeNull();
});

test("変更の合図（小分けが売れた）が来ると一覧を取り直し、残りが減る（Realtime。#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  const lotWith = (...sold: boolean[]) =>
    card({
      id: "a",
      species: "ノドグロ",
      amount_kg: 2,
      portions: 4,
      lot_portions: rowsOf(...sold),
    });
  vi.mocked(fetchFishCards)
    .mockResolvedValueOnce({ lots: [lotWith(true, false, false, false)] })
    .mockResolvedValueOnce({ lots: [lotWith(true, true, false, false)] });
  render(<FishList />);
  expect(await screen.findByText("1 つ 500g・残り 3 / 4")).toBeTruthy();
  // WantedList は押した魚が無いので購読しない。一覧の購読が 1 本だけ張られている
  expect(subscribeLotChanges).toHaveBeenCalledTimes(1);
  const onChange = vi.mocked(subscribeLotChanges).mock.calls[0][1];
  await act(async () => onChange());
  expect(await screen.findByText("1 つ 500g・残り 2 / 4")).toBeTruthy();
  expect(fetchFishCards).toHaveBeenCalledTimes(2);
});

test("一覧を離れたら購読を解除する（#66）", async () => {
  const unsubscribe = vi.fn();
  vi.mocked(subscribeLotChanges).mockReturnValue(unsubscribe);
  const { unmount } = render(<FishList />);
  await screen.findByText("ノドグロ");
  unmount();
  expect(unsubscribe).toHaveBeenCalled();
});

test("取り直しの応答が前後しても、古い応答で新しい残りを上書きしない（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  const lotWith = (...sold: boolean[]) =>
    card({ id: "a", species: "ノドグロ", amount_kg: 2, portions: 4, lot_portions: rowsOf(...sold) });
  let first: (v: { lots: FishCard[] }) => void = () => {};
  vi.mocked(fetchFishCards)
    .mockReturnValueOnce(new Promise((r) => (first = r)))
    .mockResolvedValueOnce({ lots: [lotWith(true, true, false, false)] });
  render(<FishList />);
  await waitFor(() => expect(subscribeLotChanges).toHaveBeenCalledTimes(1));
  const onChange = vi.mocked(subscribeLotChanges).mock.calls[0][1];
  await act(async () => onChange());
  expect(await screen.findByText("1 つ 500g・残り 2 / 4")).toBeTruthy();
  await act(async () => first({ lots: [lotWith(true, false, false, false)] }));
  expect(screen.getByText("1 つ 500g・残り 2 / 4")).toBeTruthy();
  expect(screen.queryByText(/残り 3 \/ 4/)).toBeNull();
});

test("取り直しが失敗しても、出ている一覧をエラー表示に置き換えない（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchFishCards)
    .mockResolvedValueOnce({ lots: fish })
    .mockResolvedValueOnce({ lots: [], error: "通信に失敗しました。" });
  render(<FishList />);
  await screen.findByText("ノドグロ");
  const onChange = vi.mocked(subscribeLotChanges).mock.calls[0][1];
  await act(async () => onChange());
  await waitFor(() => expect(fetchFishCards).toHaveBeenCalledTimes(2));
  expect(screen.getByText("ノドグロ")).toBeTruthy();
  expect(screen.queryByText("通信に失敗しました。")).toBeNull();
});

test("最初の取得が失敗したときは、これまでどおりエラーを出す", async () => {
  vi.mocked(fetchFishCards).mockResolvedValue({ lots: [], error: "一覧を読み込めませんでした。" });
  render(<FishList />);
  expect(await screen.findByText(/一覧を読み込めませんでした/)).toBeTruthy();
});
