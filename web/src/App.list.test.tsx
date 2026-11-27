import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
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
vi.mock("@/lib/ask", () => ({ requestAnswer: vi.fn() }));

import App from "./App";
import { fetchLots, insertLot } from "@/lib/lots";
import { requestAnswer } from "@/lib/ask";
import { subscribeLotChanges } from "@/lib/realtime";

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

const unsubscribe = vi.fn();

beforeEach(() => {
  vi.mocked(fetchLots).mockResolvedValue({ lots: [running] });
  vi.mocked(insertLot).mockResolvedValue({});
  vi.mocked(subscribeLotChanges).mockReturnValue(unsubscribe);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

// 購読に渡された「変わった」の合図を、ほかの端末の操作の代わりに鳴らす
function emitChange() {
  const onChange = vi.mocked(subscribeLotChanges).mock.calls.at(-1)?.[1];
  if (!onChange) throw new Error("購読されていない");
  onChange();
}

test("開くと一覧を取得し、競り中のロットが出る", async () => {
  render(<App />);
  expect(await screen.findByText("ノドグロ")).toBeTruthy();
  expect(screen.getByRole("tab", { name: "競り中（1）" })).toBeTruthy();
  expect(fetchLots).toHaveBeenCalledTimes(1);
});

test("ほかの端末で「食べたい」が押されると、取り直して件数が変わる", async () => {
  render(<App />);
  expect(await screen.findByText("食べたい 0")).toBeTruthy();
  vi.mocked(fetchLots).mockResolvedValue({
    lots: [{ ...running, wants_count: 10 }],
  });
  emitChange();
  expect(await screen.findByText("食べたい 10")).toBeTruthy();
});

test("ほかの端末で売れると、取り直して終了タブへ移る", async () => {
  render(<App />);
  await screen.findByText("ノドグロ");
  vi.mocked(fetchLots).mockResolvedValue({
    lots: [
      {
        ...running,
        buyer: "山田鮮魚",
        sold_price: 4800,
        sold_at: new Date().toISOString(),
      },
    ],
  });
  emitChange();
  expect(await screen.findByRole("tab", { name: "競り中（0）" })).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: "終了（1）" }));
  expect(screen.getByText("売約済み")).toBeTruthy();
});

test("後から始めた取得が先に返ったら、古い応答で上書きしない", async () => {
  render(<App />);
  await screen.findByText("食べたい 0");
  let resolveOld: (v: { lots: Lot[] }) => void = () => {};
  vi.mocked(fetchLots)
    .mockReturnValueOnce(new Promise((r) => (resolveOld = r)))
    .mockResolvedValueOnce({ lots: [{ ...running, wants_count: 10 }] });
  emitChange(); // 古い取得（遅れて返る）
  emitChange(); // 新しい取得
  expect(await screen.findByText("食べたい 10")).toBeTruthy();
  resolveOld({ lots: [{ ...running, wants_count: 9 }] });
  await waitFor(() => expect(fetchLots).toHaveBeenCalledTimes(3));
  await new Promise((r) => setTimeout(r, 0));
  expect(screen.getByText("食べたい 10")).toBeTruthy();
});

test("購読は接続先の client に張り、画面を閉じると解除する", async () => {
  const { unmount } = render(<App />);
  await screen.findByText("ノドグロ");
  expect(subscribeLotChanges).toHaveBeenCalledWith({}, expect.any(Function));
  unmount();
  expect(unsubscribe).toHaveBeenCalled();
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
  localStorage.setItem("fishtech:buyer", "山田水産"); // 屋号は設定画面で保存したもの（#72）
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.click(screen.getByRole("button", { name: "出品" }));
  fireEvent.change(screen.getByLabelText("魚種（カタカナ）"), {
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

test("小分けの登録に失敗しても、競りは登録できているので、一覧を取り直す（#66）", async () => {
  localStorage.setItem("fishtech:buyer", "山田水産");
  vi.mocked(insertLot).mockResolvedValue({
    error: "競りは登録できましたが、売れ残りの小分けを登録できませんでした",
    registered: true,
  });
  render(<App />);
  await screen.findByText("ノドグロ");
  fireEvent.click(screen.getByRole("button", { name: "出品" }));
  fireEvent.change(screen.getByLabelText("魚種（カタカナ）"), {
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
  expect(await screen.findByText(/小分けを登録できませんでした/)).toBeTruthy();
});

test("出品画面で魚種を入れると需給ボードが出て、ほかの端末の変更で数が変わる（#31）", async () => {
  render(<App />);
  await screen.findByText("食べたい 0");
  fireEvent.click(screen.getByRole("button", { name: "出品" }));
  fireEvent.change(screen.getByLabelText("魚種（カタカナ）"), {
    target: { value: "のどぐろ" }, // 表記ゆれでも同じ魚種として数える
  });
  const board = await screen.findByRole("region", { name: "需給ボード" });
  expect(within(board).getByText("0 件")).toBeTruthy(); // 食べたい
  expect(within(board).getByText(/出品中 1 件/)).toBeTruthy();

  // ほかの端末で「食べたい」が押され、別の出品も増えた
  vi.mocked(fetchLots).mockResolvedValue({
    lots: [
      { ...running, wants_count: 4 },
      { ...running, id: "b", amount_kg: 1.5 },
    ],
  });
  emitChange();
  await waitFor(() => expect(within(board).getByText("4 件")).toBeTruthy());
  expect(within(board).getByText(/出品中 2 件/)).toBeTruthy();
  expect(within(board).getByText(/合計 4 kg/)).toBeTruthy();
});

test("業者版に質問欄があり、送ると audience: buyer で聞いて、答えが出る（#32）", async () => {
  vi.mocked(requestAnswer).mockResolvedValue({
    ok: true,
    text: "ノドグロは石川県です。",
    source: "gemini",
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "質問" }));
  fireEvent.change(screen.getByLabelText("魚について質問する"), {
    target: { value: "ノドグロの産地は？" },
  });
  fireEvent.click(screen.getByRole("button", { name: "聞く" }));
  expect(await screen.findByText("ノドグロは石川県です。")).toBeTruthy();
  expect(requestAnswer).toHaveBeenCalledWith({
    audience: "buyer",
    question: "ノドグロの産地は？",
    lotId: null,
  });
});

test("ほかの端末の変更で一覧が取り直されると、今日の成果の数字も変わる", async () => {
  render(<App />);
  const region = await screen.findByRole("region", { name: "今日の成果" });
  await waitFor(() =>
    expect(within(region).getByText("1 件", { selector: "dd" })).toBeTruthy(),
  ); // 出品 1 件
  vi.mocked(fetchLots).mockResolvedValue({
    lots: [
      { ...running, wants_count: 7 },
      { ...running, id: "b", wants_count: 0 },
    ],
  });
  emitChange();
  await waitFor(() =>
    expect(within(region).getByText("2 件", { selector: "dd" })).toBeTruthy(),
  );
  expect(within(region).getByText("7", { selector: "dd" })).toBeTruthy();
});

test("下のタブで競り・出品・質問を切り替え、出品の入力途中でも内容が残る", async () => {
  render(<App />);
  await screen.findByText("ノドグロ");
  const nav = screen.getByRole("navigation", { name: "画面の切り替え" });
  expect(
    within(nav)
      .getByRole("button", { name: "競り" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(screen.queryByRole("button", { name: "出品する" })).toBeNull(); // 隠れている

  fireEvent.click(within(nav).getByRole("button", { name: "出品" }));
  expect(screen.queryByRole("button", { name: "ノドグロを買う" })).toBeNull();
  fireEvent.change(screen.getByLabelText("魚種（カタカナ）"), {
    target: { value: "アジ" },
  });

  fireEvent.click(within(nav).getByRole("button", { name: "競り" }));
  expect(screen.getByRole("button", { name: "ノドグロを買う" })).toBeTruthy();
  fireEvent.click(within(nav).getByRole("button", { name: "出品" }));
  expect((screen.getByLabelText("魚種（カタカナ）") as HTMLInputElement).value).toBe(
    "アジ",
  );
});

test("設定の届け先の地域で、購入者負担のカードの送料が変わる（#72）", async () => {
  vi.mocked(fetchLots).mockResolvedValue({
    lots: [{ ...running, shipping_payer: "buyer" }],
  });
  localStorage.setItem("fishtech:region", "九州");
  render(<App />);
  expect(
    await screen.findByText("＋送料 ¥2,300（購入者負担・九州まで・仮）"),
  ).toBeTruthy();
  localStorage.removeItem("fishtech:region");
});
