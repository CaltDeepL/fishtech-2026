import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Lot } from "@/lib/auction";
import type { BuyResult } from "@/lib/lots";
import { LotList } from "./LotList";

const PHOTO_URL =
  "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/22222222-2222-4222-8222-222222222222.jpg";

beforeEach(() => vi.stubEnv("VITE_SUPABASE_URL", "https://abcdefgh.supabase.co"));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const T0 = new Date("2026-11-15T03:00:00.000Z").getTime();
const at = (sec: number) => new Date(T0 + sec * 1000);
const NOW = at(0);

// 開始 5000 円 → 600 秒で下限 3000 円 → 900 秒で終了
function lot(overrides: Partial<Lot>): Lot {
  return {
    id: "x",
    seller: "山田水産",
    species: "ノドグロ",
    amount_kg: 2.5,
    method: "神経締め",
    origin: "石川県",
    landed_at: new Date(2026, 10, 15, 5, 30).toISOString(),
    start_price: 5000,
    floor_price: 3000,
    starts_at: at(-300).toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    description: null,
    buyer: null,
    buyer_region: null,
    buyer_kind: "business",
    sold_price: null,
    sold_at: null,
    created_at: at(-400).toISOString(),
    wants_count: 0,
    wants_by_reason: {},
    shipping_payer: "seller",
    photo_url: null,
    seller_boat: null,
    seller_method: null,
    seller_note: null,
    seller_face_url: null,
    seller_icon: null,
    ...overrides,
  };
}

const lots: Lot[] = [
  lot({ id: "a", species: "ノドグロ" }), // 競り中：4000 円、あと 10:00
  lot({
    id: "f",
    species: "ブリ",
    method: "活け締め", // a と本文の検索が重ならないようにする
    starts_at: at(-700).toISOString(),
  }), // 競り中：下限で止まる、あと 03:20
  lot({ id: "w", species: "アジ", starts_at: at(90).toISOString() }), // 待機中：あと 01:30
  lot({ id: "e", species: "カニ", starts_at: at(-1000).toISOString() }), // 終了
  lot({
    id: "s",
    species: "サバ",
    starts_at: at(-100).toISOString(),
    buyer: "x",
    sold_price: 4800,
    sold_at: at(-50).toISOString(),
  }), // 売約済み
];

const tab = (name: string) => screen.getByRole("tab", { name });

test("タブに件数が出て、初めは競り中のロットだけが見える", () => {
  render(<LotList lots={lots} now={NOW} />);
  expect(tab("競り中（2）")).toBeTruthy();
  expect(tab("待機中（1）")).toBeTruthy();
  expect(tab("終了（2）")).toBeTruthy();
  expect(screen.getByText("ノドグロ")).toBeTruthy();
  expect(screen.getByText("ブリ")).toBeTruthy();
  expect(screen.queryByText("アジ")).toBeNull();
  expect(screen.queryByText("カニ")).toBeNull();
});

test("カードに「食べたい」の件数が出る（0 件も、終了したロットも）", () => {
  render(
    <LotList
      lots={[
        lot({ id: "a", species: "ノドグロ", wants_count: 12 }),
        lot({ id: "b", species: "ブリ", method: "活け締め" }),
        lot({
          id: "e",
          species: "カニ",
          starts_at: at(-1000).toISOString(),
          wants_count: 3,
        }),
      ]}
      now={NOW}
    />,
  );
  expect(screen.getByText("食べたい 12")).toBeTruthy();
  expect(screen.getByText("食べたい 0")).toBeTruthy();
  fireEvent.click(tab("終了（1）"));
  expect(screen.getByText("食べたい 3")).toBeTruthy();
});

test("「食べたい」の理由の内訳（「刺身 5・焼き 2」）が出る。内訳が無ければ出さない", () => {
  render(
    <LotList
      lots={[
        lot({
          id: "a",
          species: "ノドグロ",
          wants_count: 9, // 理由なしの 2 件も数える
          wants_by_reason: { grill: 2, sashimi: 5 },
        }),
        lot({ id: "b", species: "ブリ", method: "活け締め", wants_count: 2 }),
      ]}
      now={NOW}
    />,
  );
  expect(screen.getByText("食べたい 9")).toBeTruthy();
  expect(screen.getByText("刺身 5・焼き 2")).toBeTruthy();
  // ブリの側（内訳なし）には出ない：内訳の行は 1 つだけ
  expect(screen.getAllByText(/^(刺身|焼き|煮付け|揚げ|そのほか) \d/)).toHaveLength(1);
});

test("競り中のカードに、今の値段・水揚げ時刻・終了までの時間が出る", () => {
  render(<LotList lots={lots} now={NOW} />);
  expect(screen.getByText("¥4,000")).toBeTruthy();
  expect(screen.getByText(/値下げ中・終了まで 10:00/)).toBeTruthy();
  expect(
    screen.getByText(/神経締め・石川県・水揚げ 11\/15 05:30/),
  ).toBeTruthy();
});

test("下限価格まで下がったら、下限の値段で止まっていると出る", () => {
  render(<LotList lots={lots} now={NOW} />);
  expect(screen.getByText("¥3,000")).toBeTruthy();
  expect(
    screen.getByText(/下限価格で止まっています・終了まで 03:20/),
  ).toBeTruthy();
});

test("待機中タブに、開始までの時間と開始価格が出る", () => {
  render(<LotList lots={lots} now={NOW} />);
  fireEvent.click(tab("待機中（1）"));
  expect(screen.getByText("アジ")).toBeTruthy();
  expect(screen.getByText("開始まで 01:30")).toBeTruthy();
  expect(screen.getByText("¥5,000")).toBeTruthy();
  expect(screen.queryByText("ノドグロ")).toBeNull();
});

test("終了タブに、終了したロットと売約済み（売約価格）が出る", () => {
  render(<LotList lots={lots} now={NOW} />);
  fireEvent.click(tab("終了（2）"));
  expect(screen.getByText("カニ")).toBeTruthy();
  // 終了して 100 秒。売れ残りは、消費者が買える 30 分のあいだ（#49）の残り時間を出す
  expect(screen.getByText("終了・消費者に開放中（あと 28:20）")).toBeTruthy();
  expect(screen.getByText("サバ")).toBeTruthy();
  expect(screen.getByText("売約済み")).toBeTruthy(); // 業者が買った分は、これまでどおり
  expect(screen.getByText("¥4,800")).toBeTruthy();
});

test("消費者が買った分は、「消費者が購入」と区別して出る（業者の購入は「売約済み」のまま。#49）", () => {
  const consumerSold = lot({
    id: "c",
    species: "カレイ",
    starts_at: at(-1000).toISOString(),
    buyer: "はなこ",
    buyer_kind: "consumer",
    sold_price: 3000,
    sold_at: at(-50).toISOString(),
  });
  render(<LotList lots={[consumerSold, lots[4]]} now={NOW} />);
  fireEvent.click(tab("終了（2）"));
  expect(screen.getByText("売約済み・消費者が購入")).toBeTruthy();
  expect(screen.getByText("売約済み")).toBeTruthy();
  expect(screen.getAllByText(/消費者が購入/)).toHaveLength(1);
});

test("売れ残りの「消費者に開放中」は、終了ちょうどから 30 分の直前まで。30 分ちょうどで「終了」に戻る（#49）", () => {
  // 開始 -900 秒・900 秒で、終了は NOW ちょうど
  const unsold = lot({ id: "u", starts_at: at(-900).toISOString() });
  const { rerender } = render(<LotList lots={[unsold]} now={at(-1)} />);
  expect(screen.queryByText(/消費者に開放中/)).toBeNull(); // 終了の 1 秒前は競り中

  rerender(<LotList lots={[unsold]} now={at(0)} />);
  fireEvent.click(tab("終了（1）"));
  expect(screen.getByText("終了・消費者に開放中（あと 30:00）")).toBeTruthy();

  rerender(<LotList lots={[unsold]} now={at(1799)} />);
  expect(screen.getByText("終了・消費者に開放中（あと 00:01）")).toBeTruthy();

  rerender(<LotList lots={[unsold]} now={at(1800)} />);
  expect(screen.queryByText(/消費者に開放中/)).toBeNull();
  expect(screen.getByText("終了")).toBeTruthy();
});

test("時間が進むと、競り中のロットが終了タブへ移る", () => {
  const { rerender } = render(<LotList lots={[lot({ id: "a" })]} now={NOW} />);
  expect(tab("競り中（1）")).toBeTruthy();
  rerender(<LotList lots={[lot({ id: "a" })]} now={at(600)} />); // 開始から 900 秒
  expect(tab("競り中（0）")).toBeTruthy();
  expect(tab("終了（1）")).toBeTruthy();
});

test("空のタブは「いまはありません」、読み込み中は「読み込み中…」", () => {
  const { rerender } = render(<LotList lots={[]} now={NOW} />);
  expect(screen.getByText("いまはありません")).toBeTruthy();
  rerender(<LotList lots={[]} now={NOW} loading />);
  expect(screen.getByText("読み込み中…")).toBeTruthy();
});

test("エラーは role=alert で出る", () => {
  render(<LotList lots={[]} now={NOW} error="一覧を読み込めませんでした" />);
  expect(screen.getByRole("alert").textContent).toContain(
    "一覧を読み込めませんでした",
  );
});

test("onBuy があるとき、競り中のカードにだけ「買う」が出る", () => {
  render(<LotList lots={lots} now={NOW} onBuy={vi.fn()} />);
  expect(screen.getAllByRole("button", { name: /を買う$/ })).toHaveLength(2);
  fireEvent.click(screen.getByRole("tab", { name: /待機中/ }));
  expect(screen.queryByRole("button", { name: /を買う$/ })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: /終了/ }));
  expect(screen.queryByRole("button", { name: /を買う$/ })).toBeNull();
});

test("onBuy が無ければ「買う」は出ない", () => {
  render(<LotList lots={lots} now={NOW} />);
  expect(screen.queryByRole("button", { name: /を買う$/ })).toBeNull();
});

test("買うと、そのロットを onBuy に渡し、購入した値段を出す", async () => {
  const onBuy = vi.fn().mockResolvedValue({ status: "bought", price: 3000 });
  render(<LotList lots={lots} now={NOW} onBuy={onBuy} />);
  fireEvent.click(screen.getAllByRole("button", { name: /を買う$/ })[0]);
  expect(await screen.findByText("ブリを ¥3,000 で購入しました")).toBeTruthy();
  expect(onBuy).toHaveBeenCalledWith(expect.objectContaining({ id: "f" }));
});

test.each<[string, BuyResult, string]>([
  ["売り切れ", { status: "sold_out" }, "ブリは売り切れです"],
  ["受付時間外", { status: "closed" }, "ブリは受付時間外です"],
  [
    "エラー",
    { status: "error", error: "通信に失敗しました" },
    "通信に失敗しました",
  ],
])("買えなかったとき（%s）は結果の領域に出す", async (_name, result, text) => {
  render(
    <LotList lots={lots} now={NOW} onBuy={vi.fn().mockResolvedValue(result)} />,
  );
  fireEvent.click(screen.getAllByRole("button", { name: /を買う$/ })[0]);
  expect(await screen.findByText(text)).toBeTruthy();
});

test("購入中は「買う」を押せない（二重送信の防止）", () => {
  const onBuy = vi.fn().mockReturnValue(new Promise(() => {})); // 解決しない
  render(<LotList lots={lots} now={NOW} onBuy={onBuy} />);
  const first = screen.getAllByRole("button", { name: /を買う$/ })[0];
  fireEvent.click(first);
  fireEvent.click(first); // 反映前の 2 回目
  for (const b of screen.getAllByRole("button", { name: /を買う$/ })) {
    expect((b as HTMLButtonElement).disabled).toBe(true);
  }
  expect(onBuy).toHaveBeenCalledTimes(1);
});

test("結果の領域は、買う前から描画されている（読み上げのため）", () => {
  render(<LotList lots={lots} now={NOW} onBuy={vi.fn()} />);
  expect(screen.getByRole("status").textContent).toBe("");
});

test("onBuy が例外を投げても、固定文を出して再び押せる", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const onBuy = vi.fn().mockRejectedValue(new Error("boom"));
  render(<LotList lots={lots} now={NOW} onBuy={onBuy} />);
  fireEvent.click(screen.getAllByRole("button", { name: /を買う$/ })[0]);
  expect(await screen.findByText(/購入できませんでした/)).toBeTruthy();
  expect(
    (screen.getAllByRole("button", { name: /を買う$/ })[0] as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});

test("タブを切り替えると、前の購入結果は消える", async () => {
  const onBuy = vi.fn().mockResolvedValue({ status: "sold_out" });
  render(<LotList lots={lots} now={NOW} onBuy={onBuy} />);
  fireEvent.click(screen.getAllByRole("button", { name: /を買う$/ })[0]);
  expect(await screen.findByText("ブリは売り切れです")).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: /待機中/ }));
  expect(screen.queryByText("ブリは売り切れです")).toBeNull();
});

test("カードごとに「QR を出す」ボタンがあり、押すとそのロットの URL の QR が出る（待機中・終了タブでも）", async () => {
  render(<LotList lots={lots} now={NOW} />);
  expect(
    screen.queryByRole("img", { name: "ノドグロの QR コード" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "ノドグロの QR を出す" }));
  expect(
    await screen.findByRole("img", { name: "ノドグロの QR コード" }),
  ).toBeTruthy();
  expect(screen.getByText(`${window.location.origin}/?lot=a`)).toBeTruthy();
  // もう一度押すと閉じる
  fireEvent.click(
    screen.getByRole("button", { name: "ノドグロの QR を閉じる" }),
  );
  expect(
    screen.queryByRole("img", { name: "ノドグロの QR コード" }),
  ).toBeNull();
  // 待機中タブにも出る
  fireEvent.click(tab("待機中（1）"));
  expect(screen.getByRole("button", { name: "アジの QR を出す" })).toBeTruthy();
  // 終了タブにも出る
  fireEvent.click(tab("終了（2）"));
  expect(screen.getByRole("button", { name: "カニの QR を出す" })).toBeTruthy();
});

const search = (q: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "出品を検索" }), {
    target: { value: q },
  });
const species = () =>
  screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

test("検索すると、タブの件数も一覧も絞られ、見つかった件数が出る（ひらがなでも探せる）", () => {
  render(<LotList lots={lots} now={NOW} />);
  search("ぶり");
  expect(tab("競り中（1）")).toBeTruthy();
  expect(tab("待機中（0）")).toBeTruthy();
  expect(tab("終了（0）")).toBeTruthy();
  expect(species()).toEqual(["ブリ"]);
  expect(screen.getByText("該当 1 件")).toBeTruthy();
  search("");
  expect(tab("競り中（2）")).toBeTruthy();
  expect(screen.queryByText(/該当 \d+ 件/)).toBeNull();
});

test("検索で 1 件も無ければ「条件に合う出品はありません」", () => {
  render(<LotList lots={lots} now={NOW} />);
  search("マグロ");
  expect(screen.getByText("条件に合う出品はありません")).toBeTruthy();
});

test("並べ替え：標準は終わりが近い順、人気順・値段の安い順・高い順で並び替わる", () => {
  const many = [
    lot({ id: "a", species: "ノドグロ", wants_count: 9 }), // 4000 円、あと 10:00
    lot({
      id: "b",
      species: "ブリ",
      wants_count: 1,
      start_price: 9000,
      floor_price: 6000,
      duration_sec: 600, // あと 05:00（標準では先）
    }), // 7500 円
  ];
  render(<LotList lots={many} now={NOW} />);
  const select = screen.getByRole("combobox", { name: "並べ替え" });
  expect(species()).toEqual(["ブリ", "ノドグロ"]);
  fireEvent.change(select, { target: { value: "cheap" } });
  expect(species()).toEqual(["ノドグロ", "ブリ"]);
  fireEvent.change(select, { target: { value: "expensive" } });
  expect(species()).toEqual(["ブリ", "ノドグロ"]);
  fireEvent.change(select, { target: { value: "popular" } });
  expect(species()).toEqual(["ノドグロ", "ブリ"]);
});

test("出品者負担のカードには「送料込み」、購入者負担のカードには届け先までの送料の目安が出る", () => {
  render(
    <LotList
      now={NOW}
      region="九州"
      lots={[
        lot({ id: "a", species: "ノドグロ" }),
        lot({
          id: "b",
          species: "ブリ",
          method: "活け締め",
          shipping_payer: "buyer",
        }),
      ]}
    />,
  );
  const card = (name: string) =>
    screen.getByRole("heading", { name }).closest("li") as HTMLElement;
  expect(card("ノドグロ").textContent).toContain("送料込み（出品者負担）");
  // 2.5 kg → 80 サイズ 1600 円＋九州 700 円（仮の運賃表）
  expect(card("ノドグロ").textContent).not.toContain("合計");
  expect(card("ブリ").textContent).toContain(
    "＋送料 ¥2,300（購入者負担・九州まで・仮）",
  );
});

test("届け先を渡さなければ、関東（豊洲）までの送料で出す", () => {
  render(
    <LotList
      now={NOW}
      lots={[lot({ id: "b", species: "ブリ", shipping_payer: "buyer" })]}
    />,
  );
  expect(
    screen.getByText("＋送料 ¥1,900（購入者負担・関東まで・仮）"),
  ).toBeTruthy();
});

test("購入者負担のロットを買うと、結果に送料の目安が添えられる", async () => {
  const onBuy = vi.fn(async (): Promise<BuyResult> => ({
    status: "bought",
    price: 4000,
  }));
  render(
    <LotList
      now={NOW}
      onBuy={onBuy}
      lots={[lot({ id: "a", species: "ノドグロ", shipping_payer: "buyer" })]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "ノドグロを買う" }));
  expect(
    await screen.findByText(
      "ノドグロを ¥4,000 で購入しました（別に送料 ¥1,900 の目安）",
    ),
  ).toBeTruthy();
});

test("購入者負担のカードには、今の値段＋送料の合計が出る", () => {
  // 競り中で今 4000 円（lots の a と同じ時刻）、2.5 kg・関東で送料 1,900 円
  render(
    <LotList
      now={NOW}
      lots={[lot({ id: "a", species: "ノドグロ", shipping_payer: "buyer" })]}
    />,
  );
  expect(screen.getByText("合計 ¥5,900")).toBeTruthy();
});

test("25 kg を超える購入者負担のロットは、箱を分けた送料と箱の数が出る", () => {
  render(
    <LotList
      now={NOW}
      lots={[
        lot({
          id: "a",
          species: "マダコ",
          amount_kg: 40,
          shipping_payer: "buyer",
        }),
      ]}
    />,
  );
  expect(
    screen.getByText("＋送料 ¥5,700（2 箱・購入者負担・関東まで・仮）"),
  ).toBeTruthy();
});

test("写真のあるロットはカードに写真が出る。無いロットは今までどおり（#47）", () => {
  render(
    <LotList
      lots={[
        lot({ id: "p", species: "ノドグロ", photo_url: PHOTO_URL }),
        lot({ id: "n", species: "ブリ", photo_url: null }),
      ]}
      now={NOW}
    />,
  );
  expect(
    screen.getByRole("img", { name: "ノドグロ" }).getAttribute("src"),
  ).toBe(PHOTO_URL);
  expect(screen.queryByRole("img", { name: "ブリ" })).toBeNull();
});

test("自分の Storage でない写真の URL は、読み込まない（#47）", () => {
  render(
    <LotList
      lots={[lot({ photo_url: "https://evil.example/a.jpg" })]}
      now={NOW}
    />,
  );
  expect(screen.queryByRole("img")).toBeNull();
});

test("プロフィールのあるロットはカードに「屋号（船名）」と顔写真が出る。無いロットは今までどおり（#51）", () => {
  const face =
    "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/33333333-3333-4333-8333-333333333333.jpg";
  render(
    <LotList
      lots={[
        lot({
          id: "p",
          species: "ノドグロ",
          seller: "山田水産",
          seller_boat: "第三海幸丸",
          seller_face_url: face,
        }),
        lot({ id: "n", species: "ブリ" }),
      ]}
      now={NOW}
    />,
  );
  const badges = screen.getAllByTestId("seller-badge");
  expect(badges).toHaveLength(1);
  expect(badges[0].textContent).toContain("山田水産（第三海幸丸）");
  expect(
    screen.getByRole("img", { name: "山田水産の顔写真" }).getAttribute("src"),
  ).toBe(face);
});
