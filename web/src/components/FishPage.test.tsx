import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Lot, PortionState } from "@/lib/auction";

vi.mock("@/lib/supabase", () => ({ supabase: {} })); // 接続先がある状態
vi.mock("@/lib/lots", () => ({
  fetchLot: vi.fn(),
  addWant: vi.fn(),
  buyPortion: vi.fn(),
}));
vi.mock("@/lib/ask", () => ({ requestAnswer: vi.fn() }));
vi.mock("@/lib/realtime", () => ({ subscribeLotChanges: vi.fn() }));
vi.mock("@/lib/useNow", () => ({ useNow: vi.fn() }));

import { FishPage } from "./FishPage";
import { requestAnswer } from "@/lib/ask";
import { addWant, buyPortion, fetchLot } from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";
import { shippingFee } from "@/lib/shipping";
import { useNow } from "@/lib/useNow";

const ID = "11111111-1111-4111-8111-111111111111";

const lot: Lot & PortionState = {
  id: ID,
  seller: "山田水産",
  species: "ノドグロ",
  amount_kg: 2.5,
  method: "神経締め",
  origin: "石川県輪島",
  landed_at: new Date(2026, 10, 15, 5, 30).toISOString(),
  start_price: 5000,
  floor_price: 3000,
  starts_at: new Date(2026, 10, 15, 6, 0).toISOString(),
  duration_sec: 900,
  decline_sec: 600,
  description: "脂がのったノドグロです。",
  buyer: null,
  buyer_region: null,
  buyer_kind: "business",
  sold_price: null,
  sold_at: null,
  created_at: new Date().toISOString(),
  wants_count: 0,
  wants_by_reason: {},
  shipping_payer: "seller",
  portions: 1,
  lot_portions: [{ id: "portion-1", no: 1, sold_at: null }],
  photo_url: null,
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  brand: null,
  seller_face_url: null,
};

// QR を読むのは買われたあとなので、売約済みでも開ける
const sold: Lot & PortionState = {
  ...lot,
  buyer: "銀座の寿司店",
  sold_price: 4200,
  sold_at: new Date(2026, 10, 15, 6, 5).toISOString(),
};

// lot の終了（開始 + 900 秒）からの経過で、画面の時計を決める。窓（売れ残りを買える 30 分）は終了から 1800 秒
const END_MS = new Date(lot.starts_at).getTime() + lot.duration_sec * 1000;
const nowAt = (msAfterEnd: number) => new Date(END_MS + msAfterEnd);
const WINDOW_MS = 30 * 60 * 1000;

beforeEach(() => {
  localStorage.clear();
  vi.mocked(useNow).mockReturnValue(nowAt(2 * WINDOW_MS)); // 窓が閉じたあと
  vi.mocked(fetchLot).mockResolvedValue({ lot });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("魚種・産地・締め方・水揚げ時刻・出品者が出る", async () => {
  render(<FishPage lotId={ID} />);
  expect(
    (await screen.findByRole("heading", { name: "ノドグロ" })).textContent,
  ).toBe("ノドグロ");
  const page = document.body.textContent ?? "";
  expect(page).toContain("石川県輪島");
  expect(page).toContain("神経締め");
  expect(page).toContain("11/15 05:30");
  expect(page).toContain("山田水産");
  expect(fetchLot).toHaveBeenCalledWith(expect.anything(), ID);
});

test("魚の量（kg）が項目の札に出る。競りのあいだも出し、値段は出さない（#65）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(-1)); // 競り中
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(screen.getByText("量")).toBeTruthy();
  expect(screen.getByText("2.5 kg")).toBeTruthy();
  expect(document.body.textContent).not.toContain("¥");
});

test("説明文があれば出し、無ければ何も出さない", async () => {
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(screen.getByText("脂がのったノドグロです。")).toBeTruthy();
  cleanup();

  vi.mocked(fetchLot).mockResolvedValue({ lot: { ...lot, description: null } });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(document.body.textContent).not.toContain("脂がのった");
});

test("売約済みの魚でも開けて、買う機能・値段・購入者は出ない", async () => {
  vi.mocked(fetchLot).mockResolvedValue({ lot: sold });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  const page = document.body.textContent ?? "";
  expect(page).toContain("山田水産");
  expect(page).not.toContain("銀座の寿司店");
  expect(page).not.toContain("¥");
  expect(page).not.toContain("4,200");
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
  expect(screen.getByRole("button", { name: "食べたい" })).toBeTruthy();
});

test("uuid でない id や、存在しない id は「見つかりません」", async () => {
  render(<FishPage lotId={null} />);
  expect(await screen.findByText("魚が見つかりません")).toBeTruthy();
  expect(fetchLot).not.toHaveBeenCalled();
  cleanup();

  vi.mocked(fetchLot).mockResolvedValue({ lot: null });
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText("魚が見つかりません")).toBeTruthy();
});

test("取得に失敗したらエラーを出し、「もう一度試す」で取り直せる", async () => {
  vi.mocked(fetchLot).mockResolvedValueOnce({
    lot: null,
    error: "通信に失敗しました（テスト）",
  });
  render(<FishPage lotId={ID} />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "通信に失敗しました（テスト）",
  );
  fireEvent.click(screen.getByRole("button", { name: "もう一度試す" }));
  expect(await screen.findByRole("heading", { name: "ノドグロ" })).toBeTruthy();
  expect(fetchLot).toHaveBeenCalledTimes(2);
});

test("「食べたい」を押すと、端末 ID つきで記録し、記録済みを出す", async () => {
  vi.mocked(addWant).mockResolvedValue({ status: "added" });
  render(<FishPage lotId={ID} />);
  fireEvent.click(await screen.findByRole("button", { name: "食べたい" }));
  expect(await screen.findByText("「食べたい」を記録しました")).toBeTruthy();
  expect(addWant).toHaveBeenCalledWith(
    expect.anything(),
    ID,
    localStorage.getItem("fishtech:device"),
    undefined, // 理由を選ばなかった
  );
  expect(localStorage.getItem("fishtech:device")).toMatch(/^[0-9a-f-]{36}$/);
  const done = screen.getByRole("button", { name: "食べたい済み" });
  expect((done as HTMLButtonElement).disabled).toBe(true);
});

test("理由のスタンプは 5 つ。選ばなくても「食べたい」を押せる（理由なしで送る）", async () => {
  vi.mocked(addWant).mockResolvedValue({ status: "added" });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  const group = screen.getByRole("group", { name: /どう食べたい/ });
  const labels = Array.from(group.querySelectorAll("button")).map(
    (b) => b.textContent,
  );
  expect(labels).toEqual(["刺身", "焼き", "煮付け", "揚げ", "そのほか"]);
  for (const b of group.querySelectorAll("button")) {
    expect(b.getAttribute("aria-pressed")).toBe("false");
  }
  fireEvent.click(screen.getByRole("button", { name: "食べたい" }));
  expect(await screen.findByText("「食べたい」を記録しました")).toBeTruthy();
  expect(vi.mocked(addWant).mock.calls[0][3]).toBeUndefined();
});

test("理由を選んで「食べたい」を押すと、その理由つきで記録する。押したあとは選び直せない", async () => {
  vi.mocked(addWant).mockResolvedValue({ status: "added" });
  render(<FishPage lotId={ID} />);
  fireEvent.click(await screen.findByRole("button", { name: "焼き" }));
  expect(
    screen.getByRole("button", { name: "焼き" }).getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "食べたい" }));
  expect(await screen.findByText("「食べたい」を記録しました")).toBeTruthy();
  expect(addWant).toHaveBeenCalledWith(
    expect.anything(),
    ID,
    localStorage.getItem("fishtech:device"),
    "grill",
  );
  const group = screen.getByRole("group", { name: /どう食べたい/ });
  for (const b of group.querySelectorAll("button")) {
    expect((b as HTMLButtonElement).disabled).toBe(true);
  }
});

test("選んだ理由をもう一度押すと外れ、別の理由を押すと切り替わる（常に 1 つまで）", async () => {
  vi.mocked(addWant).mockResolvedValue({ status: "added" });
  render(<FishPage lotId={ID} />);
  const pressed = (name: string) =>
    screen.getByRole("button", { name }).getAttribute("aria-pressed");
  fireEvent.click(await screen.findByRole("button", { name: "刺身" }));
  fireEvent.click(screen.getByRole("button", { name: "揚げ" }));
  expect(pressed("刺身")).toBe("false");
  expect(pressed("揚げ")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "揚げ" }));
  expect(pressed("揚げ")).toBe("false");
  fireEvent.click(screen.getByRole("button", { name: "食べたい" }));
  await screen.findByText("「食べたい」を記録しました");
  expect(vi.mocked(addWant).mock.calls[0][3]).toBeUndefined();
});

test("記録に失敗したら、選んだ理由は残して押し直せる", async () => {
  vi.mocked(addWant)
    .mockResolvedValueOnce({ status: "error", error: "記録できませんでした" })
    .mockResolvedValueOnce({ status: "added" });
  render(<FishPage lotId={ID} />);
  fireEvent.click(await screen.findByRole("button", { name: "煮付け" }));
  fireEvent.click(screen.getByRole("button", { name: "食べたい" }));
  await screen.findByText("記録できませんでした");
  expect(
    screen.getByRole("button", { name: "煮付け" }).getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "食べたい" }));
  await screen.findByText("「食べたい」を記録しました");
  expect(vi.mocked(addWant).mock.calls[1][3]).toBe("simmer");
});

test("すでに記録済み（一意制約）でも、記録済みとして出す", async () => {
  vi.mocked(addWant).mockResolvedValue({ status: "already" });
  render(<FishPage lotId={ID} />);
  fireEvent.click(await screen.findByRole("button", { name: "食べたい" }));
  expect(await screen.findByText("「食べたい」を記録しました")).toBeTruthy();
});

test("記録済みの魚は、開き直しても「食べたい済み」で、再送できない", async () => {
  vi.mocked(addWant).mockResolvedValue({ status: "added" });
  const first = render(<FishPage lotId={ID} />);
  fireEvent.click(await screen.findByRole("button", { name: "食べたい" }));
  await screen.findByText("「食べたい」を記録しました");
  first.unmount();

  render(<FishPage lotId={ID} />);
  const button = await screen.findByRole("button", { name: "食べたい済み" });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(button);
  expect(addWant).toHaveBeenCalledTimes(1);
});

test("記録に失敗したらエラーを出し、押し直せる（済みにはしない）", async () => {
  vi.mocked(addWant)
    .mockResolvedValueOnce({
      status: "error",
      error: "記録できません（テスト）",
    })
    .mockResolvedValueOnce({ status: "added" });
  render(<FishPage lotId={ID} />);
  fireEvent.click(await screen.findByRole("button", { name: "食べたい" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "記録できません（テスト）",
  );
  expect(localStorage.getItem("fishtech:wanted")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "食べたい" }));
  expect(await screen.findByText("「食べたい」を記録しました")).toBeTruthy();
});

test("送信中に重ねて押しても、1 回しか送らない", async () => {
  let finish: (r: { status: "added" }) => void = () => {};
  vi.mocked(addWant).mockReturnValue(new Promise((r) => (finish = r)));
  render(<FishPage lotId={ID} />);
  const button = await screen.findByRole("button", { name: "食べたい" });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(addWant).toHaveBeenCalledTimes(1));
  finish({ status: "added" });
  expect(await screen.findByText("「食べたい」を記録しました")).toBeTruthy();
  expect(addWant).toHaveBeenCalledTimes(1);
});

test("消費者版に質問欄があり、audience: consumer と開いている魚の id で聞く（#32）", async () => {
  vi.mocked(requestAnswer).mockResolvedValue({
    ok: true,
    text: "石川県輪島です。",
    source: "gemini",
  });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  fireEvent.change(screen.getByLabelText("魚について質問する"), {
    target: { value: "この魚の産地は？" },
  });
  fireEvent.click(screen.getByRole("button", { name: "聞く" }));
  expect(await screen.findByText("石川県輪島です。")).toBeTruthy();
  expect(requestAnswer).toHaveBeenCalledWith({
    audience: "consumer",
    question: "この魚の産地は？",
    lotId: ID,
  });
});

test("見つからない魚・読み込み中・失敗のページには、質問欄を出さない", async () => {
  vi.mocked(fetchLot).mockResolvedValue({ lot: null });
  render(<FishPage lotId={ID} />);
  await screen.findByText("魚が見つかりません");
  expect(screen.queryByLabelText("魚について質問する")).toBeNull();
});

test("写真があれば魚のページに出し、無ければ何も出さない（#47）", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://abcdefgh.supabase.co");
  const url =
    "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/22222222-2222-4222-8222-222222222222.jpg";
  vi.mocked(fetchLot).mockResolvedValue({ lot: { ...lot, photo_url: url } });
  const { unmount } = render(<FishPage lotId={ID} />);
  expect(
    (await screen.findByRole("img", { name: "ノドグロ" })).getAttribute("src"),
  ).toBe(url);
  unmount();

  vi.mocked(fetchLot).mockResolvedValue({ lot });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(screen.queryByRole("img", { name: "ノドグロ" })).toBeNull();
  vi.unstubAllEnvs();
});

const buyButton = () => screen.getByRole("button", { name: "ノドグロを買う" });

test("競り中と待機中は、値段も「買う」も名前欄も出さない（#49）", async () => {
  for (const msAfterEnd of [-1, -(lot.duration_sec * 1000) - 1]) {
    vi.mocked(useNow).mockReturnValue(nowAt(msAfterEnd)); // 終了の 1 ミリ秒前／開始前
    const { unmount } = render(<FishPage lotId={ID} />);
    await screen.findByRole("heading", { name: "ノドグロ" });
    expect(document.body.textContent).not.toContain("¥");
    expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
    expect(screen.queryByText(/名前/)).toBeNull();
    unmount();
  }
});

test("売れ残って終了したあとの 30 分は、下限価格・残り時間・設定の名前と届け先・「買う」が出る（#49・#72）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0)); // 終了ちょうど
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText("¥3,000")).toBeTruthy();
  expect(screen.getByText(/あと 30:00/)).toBeTruthy();
  expect(screen.getByText("送料込み（出品者負担）")).toBeTruthy();
  expect(screen.getByText("名前：はなこ／届け先：関東（豊洲）")).toBeTruthy();
  expect(screen.queryByLabelText(/名前/)).toBeNull(); // 入力欄は設定画面に移した（#72）
  expect(
    screen.getByRole("link", { name: "設定で変える" }).getAttribute("href"),
  ).toBe("/?view=consumer-settings");
  expect(buyButton()).toBeTruthy();
  expect(document.body.textContent).not.toContain("¥5,000"); // 開始価格は出さない
});

test("売れ残りを買う欄に、量とまるごとの値段、100g あたりの目安が出る（#65）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥3,000");
  const offer = screen.getByRole("region", { name: "売れ残りを買う" });
  // 2.5 kg・¥3,000 → 100g あたり ¥120
  expect(within(offer).getByText(/2\.5 kg まるごとの値段/)).toBeTruthy();
  expect(within(offer).getByText(/100g あたり ¥120（目安）/)).toBeTruthy();
});

test("量が 0 のような異常な値でも、100g あたりの行だけ消えて、ほかは崩れない（#65）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot).mockResolvedValue({ lot: { ...lot, amount_kg: 0 } });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥3,000");
  expect(screen.queryByText(/100g あたり/)).toBeNull();
  expect(screen.getByText(/0 kg まるごとの値段/)).toBeTruthy();
  expect(buyButton()).toBeTruthy();
});

test("窓は終了ちょうどから 30 分の 1 ミリ秒前まで。30 分ちょうどで「買う」は消える（#49）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(WINDOW_MS - 1));
  const { unmount } = render(<FishPage lotId={ID} />);
  expect(await screen.findByText(/あと 00:01/)).toBeTruthy();
  expect(buyButton()).toBeTruthy();
  unmount();

  vi.mocked(useNow).mockReturnValue(nowAt(WINDOW_MS));
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText("この魚の受付は終わりました")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
  expect(document.body.textContent).not.toContain("¥");
  expect(screen.queryByText(/100g あたり/)).toBeNull(); // 窓が閉じたら目安も出さない（#65）
});

test("すでに売れた魚は、窓の中でも「売れました」で、買えない", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000));
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...lot, sold_at: new Date(END_MS - 1000).toISOString() },
  });
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText("この魚は売れました")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
  expect(document.body.textContent).not.toContain("¥");
  expect(screen.queryByText(/100g あたり/)).toBeNull(); // 売れたあとは目安も出さない（#65）
});

test("設定で名前を決めていないと、設定へ誘導し、買おうとしても送らない（#72）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥3,000");
  expect(
    screen.getByRole("link", { name: "設定で入れる" }).getAttribute("href"),
  ).toBe("/?view=consumer-settings");
  fireEvent.click(buyButton());
  expect(await screen.findByText(/設定画面で入れてください/)).toBeTruthy();
  expect(buyPortion).not.toHaveBeenCalled();
});

test("設定の名前で買うと、下限価格で購入し、結果だけを出す（#49・#72）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "  はなこ  ");
  vi.mocked(buyPortion).mockResolvedValue({
    status: "bought",
    price: 3000, count: 1
  });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥3,000");
  fireEvent.click(buyButton());
  expect(
    await screen.findByText("ノドグロを ¥3,000 で購入しました"),
  ).toBeTruthy();
  expect(buyPortion).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ floor_price: 3000, portions: 1 }),
    ["portion-1"],
    "はなこ",
    expect.any(Date),
    "関東",
  );
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull(); // 買えたあとは出さない
});

test("設定で保存した地域が、届け先として見える。読むだけで、書き換えない（#72）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  localStorage.setItem("fishtech:region", "九州");
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥3,000");
  expect(screen.getByText("名前：はなこ／届け先：九州")).toBeTruthy();
  expect(screen.queryByLabelText(/届け先の地域/)).toBeNull();
});

test("購入者負担の魚は、設定の地域の送料の目安と合計を出し、購入にも地域を渡す（#49・#72）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  localStorage.setItem("fishtech:region", "九州");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...lot, shipping_payer: "buyer" },
  });
  vi.mocked(buyPortion).mockResolvedValue({
    status: "bought",
    price: 3000, count: 1
  });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥3,000");
  const kyushu = shippingFee(lot.amount_kg, "九州") as number;
  expect(
    screen.getByText(`合計 ¥${(3000 + kyushu).toLocaleString("ja-JP")}`),
  ).toBeTruthy();

  fireEvent.click(buyButton());
  expect(
    await screen.findByText(
      `ノドグロを ¥3,000 で購入しました（別に送料 ¥${kyushu.toLocaleString("ja-JP")} の目安）`,
    ),
  ).toBeTruthy();
  expect(buyPortion).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    ["portion-1"],
    "はなこ",
    expect.any(Date),
    "九州",
  );
});

test("先に売れていたら「売り切れ」を出し、魚を取り直して「売れました」に変わる", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  vi.mocked(buyPortion).mockResolvedValue({ status: "sold_out" });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥3,000");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...lot, sold_at: new Date(END_MS).toISOString() },
  });
  fireEvent.click(buyButton());
  expect(await screen.findByText("この魚は売れました")).toBeTruthy();
  expect(screen.getByText("ノドグロは売り切れです")).toBeTruthy();
  expect(fetchLot).toHaveBeenCalledTimes(2);
});

test("受付時間外・エラーは文言を出し、買えていなければ押し直せる。重ねて押しても 1 回だけ送る", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  let finish: (r: { status: "closed" }) => void = () => {};
  vi.mocked(buyPortion)
    .mockReturnValueOnce(new Promise((r) => (finish = r)))
    .mockResolvedValueOnce({
      status: "error",
      error: "購入できません（テスト）",
    });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥3,000");
  fireEvent.click(buyButton());
  fireEvent.click(buyButton());
  await waitFor(() => expect(buyPortion).toHaveBeenCalledTimes(1));
  finish({ status: "closed" });
  expect(await screen.findByText("ノドグロは受付時間外です")).toBeTruthy();

  fireEvent.click(buyButton());
  expect(await screen.findByText("購入できません（テスト）")).toBeTruthy();
  expect(buyPortion).toHaveBeenCalledTimes(2);
});

test("出品者のプロフィールがあれば魚のページに枠を出し、無ければ枠ごと出さない（#51）", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://abcdefgh.supabase.co");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: {
      ...lot,
      seller_boat: "第三海幸丸",
      seller_method: "一本釣りで、釣ってすぐ神経締め",
      seller_note: "今朝の海はおだやかでした",
      seller_face_url:
        "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/33333333-3333-4333-8333-333333333333.jpg",
    },
  });
  const { unmount } = render(<FishPage lotId={ID} />);
  const frame = await screen.findByRole("region", {
    name: "出品者のプロフィール",
  });
  expect(frame.textContent).toContain("船：第三海幸丸");
  expect(frame.textContent).toContain("一本釣りで、釣ってすぐ神経締め");
  expect(frame.textContent).toContain("今朝の海はおだやかでした");
  expect(screen.getByRole("img", { name: "山田水産の顔写真" })).toBeTruthy();
  unmount();

  vi.mocked(fetchLot).mockResolvedValue({ lot });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(screen.queryByRole("region", { name: "出品者のプロフィール" })).toBeNull();
  vi.unstubAllEnvs();
});

test("水揚げからの経過時間が出て、時計が進むと変わる（#52）", async () => {
  // 水揚げ 05:30 → 画面の時計は 07:15（1 時間 45 分）
  const { rerender } = render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(document.body.textContent).toContain("水揚げから 1 時間");
  // 2 時間 30 分後に時計が進む
  vi.mocked(useNow).mockReturnValue(
    new Date(new Date(lot.landed_at).getTime() + 150 * 60 * 1000),
  );
  rerender(<FishPage lotId={ID} />);
  expect(document.body.textContent).toContain("水揚げから 2 時間");
  expect(document.body.textContent).not.toContain("水揚げから 1 時間");
});

test("その月が旬の魚には「旬」と、しきい値・根拠が出る（#52）", async () => {
  vi.mocked(fetchLot).mockResolvedValue({ lot: { ...lot, species: "サケ" } });
  render(<FishPage lotId={ID} />); // 時計は 11 月。サケは 11 月が月平均の約 9 倍
  await screen.findByRole("heading", { name: "サケ" });
  const badges = screen.getByTestId("fish-badges");
  expect(badges.textContent).toContain("旬");
  expect(badges.textContent).toContain("2022〜2025 年の石川県の水揚げ");
  expect(badges.textContent).toContain("1.5 倍以上");
});

test("旬でもめずらしくもなく、人気でもなければ、バッジは出ない（#52）", async () => {
  render(<FishPage lotId={ID} />); // ノドグロの 11 月は月平均の約 0.7 倍
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(screen.queryByTestId("fish-badges")).toBeNull();
});

test("食べたいが 5 人以上なら「人気」が出る（#52）", async () => {
  vi.mocked(fetchLot).mockResolvedValue({ lot: { ...lot, wants_count: 5 } });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  const badges = screen.getByTestId("fish-badges");
  expect(badges.textContent).toContain("人気");
  expect(badges.textContent).toContain("5 人以上");
});

test("出品者が選んだブランドのバッジと、「出品者が申告」・時期の目安・出典が出る（#62）", async () => {
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...lot, brand: "kano_gani" },
  });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  const badges = screen.getByTestId("fish-badges");
  expect(badges.textContent).toContain("加能ガニ");
  expect(badges.textContent).toContain("出品者が申告したブランド");
  expect(badges.textContent).toContain("11/6〜3/20");
  const link = within(badges).getByRole("link", {
    name: "石川県「百万石の極み」",
  });
  expect(link.getAttribute("href")).toBe(
    "https://www.pref.ishikawa.lg.jp/nousei/brand/hyakumngokunokiwami.html",
  );
  // ロゴ（画像）は使わない。文字のバッジだけ
  expect(within(badges).queryByRole("img")).toBeNull();
});

test("ブランドがあっても、ほかのバッジ（旬・人気）と並んで出る。ブランドが先頭（#62）", async () => {
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...lot, species: "サケ", brand: "kobako_gani", wants_count: 5 },
  });
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "サケ" });
  const items = within(screen.getByTestId("fish-badges"))
    .getAllByRole("list")[0]
    .querySelectorAll("li");
  expect([...items].map((li) => li.textContent)).toEqual([
    "香箱ガニ",
    "旬",
    "人気",
  ]);
});

test("ブランドが無い魚には、ブランドのバッジも出品者の申告の文も出ない（#62）", async () => {
  render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  expect(document.body.textContent).not.toContain("出品者が申告したブランド");
});

// ── 小分け（#66）──────────────────────────────────────────
// 2.5 kg・下限 ¥3,000 を 4 つに分ける：1 つ 625g・¥750。番号 1・2 が売れ、3・4 が残っている
const dividedLot = (sold: boolean[] = [true, true, false, false]) => ({
  ...lot,
  portions: 4,
  lot_portions: sold.map((s, i) => ({
    id: `portion-${i + 1}`,
    no: i + 1,
    sold_at: s ? new Date(END_MS + 1000).toISOString() : null,
  })),
});

test("小分けのロットは、1 つの値段・量・残り n / m・100g あたりが出る。丸ごとの値段は出さない（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot).mockResolvedValue({ lot: dividedLot() });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750"); // 3,000 ÷ 4
  const offer = screen.getByRole("region", { name: "売れ残りを買う" });
  expect(within(offer).getByText(/1 つ 625g・残り 2 \/ 4/)).toBeTruthy();
  // 625g・¥750 → 100g あたり ¥120
  expect(within(offer).getByText(/100g あたり ¥120（目安）/)).toBeTruthy();
  expect(within(offer).getByText(/先着で、1 人で何個でも買えます/)).toBeTruthy();
  expect(within(offer).queryByText(/まるごとの値段/)).toBeNull();
  expect(document.body.textContent).not.toContain("¥3,000");
  expect(screen.getByRole("button", { name: "ノドグロを買う" }).textContent).toBe(
    "1 つ買う",
  );
});

test("小分けは、円未満を切り上げた値段で出る（下限 ¥3,001・4 つ → ¥751。DB の policy と同じ）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...dividedLot(), floor_price: 3001 },
  });
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText("¥751")).toBeTruthy();
});

test("小分けを買うと、売れていない小分けのうち番号がいちばん小さい 1 つを、小分けの値段で買う（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  vi.mocked(fetchLot).mockResolvedValue({ lot: dividedLot() });
  vi.mocked(buyPortion).mockResolvedValue({ status: "bought", price: 750, count: 1 });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  fireEvent.click(buyButton());
  expect(
    await screen.findByText("ノドグロを 1 つ（625g）¥750 で購入しました"),
  ).toBeTruthy();
  expect(buyPortion).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ floor_price: 3000, portions: 4 }),
    ["portion-3"], // 1・2 は売れている。次は 3
    "はなこ",
    expect.any(Date),
    "関東",
  );
});

test("売れた順が前後していても、売れていない中でいちばん小さい番号を買う", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: dividedLot([false, true, false, false]),
  });
  vi.mocked(buyPortion).mockResolvedValue({ status: "bought", price: 750, count: 1 });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  fireEvent.click(buyButton());
  await waitFor(() => expect(buyPortion).toHaveBeenCalledTimes(1));
  expect(vi.mocked(buyPortion).mock.calls[0][2]).toEqual(["portion-1"]);
});

test("小分けの購入者負担の送料は、1 つぶんの量（625g）で目安を出す（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:region", "九州");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...dividedLot(), shipping_payer: "buyer" },
  });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  const fee = shippingFee(0.625, "九州") as number;
  expect(
    screen.getByText(`合計 ¥${(750 + fee).toLocaleString("ja-JP")}`),
  ).toBeTruthy();
});

const qtySelect = () => screen.getByLabelText("買う数") as HTMLSelectElement;

test("まとめ買い（ADR 0007）：残りの数まで個数を選べ、選ぶと合計とボタンの文言が変わる", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot).mockResolvedValue({ lot: dividedLot() }); // 残り 2
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  expect([...qtySelect().options].map((o) => o.value)).toEqual(["1", "2"]);
  expect(qtySelect().value).toBe("1");
  fireEvent.change(qtySelect(), { target: { value: "2" } });
  expect(screen.getByText("2 つで ¥1,500・1,250g")).toBeTruthy();
  expect(buyButton().textContent).toBe("2 つ買う");
});

test("まとめ買い：残りが 1 つ以下のときは、個数の選択を出さない", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot).mockResolvedValue({
    lot: dividedLot([true, true, true, false]),
  });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  expect(screen.queryByLabelText("買う数")).toBeNull();
  expect(buyButton().textContent).toBe("1 つ買う");
});

test("まとめ買い：選んだ個数ぶん、番号が小さい売れていない小分けを 1 回で買い、合計を知らせる", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: dividedLot([true, false, false, false]),
  });
  vi.mocked(buyPortion).mockResolvedValue({
    status: "bought",
    price: 750,
    count: 3,
  });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  fireEvent.change(qtySelect(), { target: { value: "3" } });
  fireEvent.click(buyButton());
  expect(
    await screen.findByText("ノドグロを 3 つ（1,875g）合計 ¥2,250 で購入しました"),
  ).toBeTruthy();
  expect(buyPortion).toHaveBeenCalledTimes(1);
  expect(buyPortion).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ floor_price: 3000, portions: 4 }),
    ["portion-2", "portion-3", "portion-4"], // 1 は売れている
    "はなこ",
    expect.any(Date),
    "関東",
  );
});

test("まとめ買い：一部が先に買われていたら、買えた数だけ知らせて魚を取り直す", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: dividedLot([false, false, false, false]),
  });
  vi.mocked(buyPortion).mockResolvedValue({
    status: "bought",
    price: 750,
    count: 2,
  });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  fireEvent.change(qtySelect(), { target: { value: "3" } });
  fireEvent.click(buyButton());
  expect(
    await screen.findByText(
      "ノドグロを 3 つのうち 2 つ（1,250g）合計 ¥1,500 で購入しました。残りの 1 つは先に買われました",
    ),
  ).toBeTruthy();
  expect(fetchLot).toHaveBeenCalledTimes(2); // 取り直す
});

test("まとめ買い：購入者負担の送料は、買う個数ぶんの合計の量で目安を出す", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:region", "九州");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...dividedLot(), shipping_payer: "buyer" },
  });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  fireEvent.change(qtySelect(), { target: { value: "2" } });
  const fee = shippingFee(0.625 * 2, "九州") as number;
  expect(
    screen.getByText(`合計 ¥${(1500 + fee).toLocaleString("ja-JP")}`),
  ).toBeTruthy();
});

test("まとめ買い：選んだ個数が、取り直して減った残りより多ければ、残りまでに丸める", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot)
    .mockResolvedValueOnce({ lot: dividedLot([false, false, false, false]) })
    .mockResolvedValueOnce({ lot: dividedLot([true, true, true, false]) });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  fireEvent.change(qtySelect(), { target: { value: "4" } });
  const onChange = vi.mocked(subscribeLotChanges).mock.calls[0][1];
  await act(async () => onChange());
  expect(await screen.findByText(/残り 1 \/ 4/)).toBeTruthy();
  expect(buyButton().textContent).toBe("1 つ買う");
});

test("小分けが先に買われたら、その 1 つが売れたことを知らせて魚を取り直す。残りがあれば買える（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  vi.mocked(fetchLot).mockResolvedValue({ lot: dividedLot() });
  vi.mocked(buyPortion).mockResolvedValue({ status: "sold_out" });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  vi.mocked(fetchLot).mockResolvedValue({
    lot: dividedLot([true, true, true, false]),
  });
  fireEvent.click(buyButton());
  expect(
    await screen.findByText(/その 1 つは、先に買われました/),
  ).toBeTruthy();
  expect(await screen.findByText(/残り 1 \/ 4/)).toBeTruthy();
  expect(buyButton()).toBeTruthy(); // 残りがあるので、買える
});

test("小分けが全部売れたら「この魚は売れました」で、買えない（窓の中でも）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(60 * 1000));
  vi.mocked(fetchLot).mockResolvedValue({
    lot: dividedLot([true, true, true, true]),
  });
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText("この魚は売れました")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
  expect(document.body.textContent).not.toContain("¥");
});

test("小分けの行が無いロット（出品の 2 段目に失敗したもの）は、窓の中でも買えない", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot).mockResolvedValue({
    lot: { ...lot, portions: 2, lot_portions: [] },
  });
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText("この魚の受付は終わりました")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
});

test("変更の合図（ほかの人が小分けを買った）が来ると魚を取り直し、残りが減る。購入欄の文言も変わる（Realtime。#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot)
    .mockResolvedValueOnce({ lot: dividedLot([true, false, false, false]) })
    .mockResolvedValueOnce({ lot: dividedLot([true, true, false, false]) });
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText(/1 つ 625g・残り 3 \/ 4/)).toBeTruthy();
  expect(subscribeLotChanges).toHaveBeenCalledTimes(1);
  const onChange = vi.mocked(subscribeLotChanges).mock.calls[0][1];
  await act(async () => onChange());
  expect(await screen.findByText(/1 つ 625g・残り 2 \/ 4/)).toBeTruthy();
  expect(fetchLot).toHaveBeenCalledTimes(2);
});

test("最後の 1 つが売れた合図で、「この魚は売れました」に変わる（Realtime。#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  vi.mocked(fetchLot)
    .mockResolvedValueOnce({ lot: dividedLot([true, true, true, false]) })
    .mockResolvedValueOnce({ lot: dividedLot([true, true, true, true]) });
  render(<FishPage lotId={ID} />);
  await screen.findByText(/残り 1 \/ 4/);
  const onChange = vi.mocked(subscribeLotChanges).mock.calls[0][1];
  await act(async () => onChange());
  expect(await screen.findByText("この魚は売れました")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /買う/ })).toBeNull();
});

test("魚のページを離れたら購読を解除する（#66）", async () => {
  const unsubscribe = vi.fn();
  vi.mocked(subscribeLotChanges).mockReturnValue(unsubscribe);
  const { unmount } = render(<FishPage lotId={ID} />);
  await screen.findByRole("heading", { name: "ノドグロ" });
  unmount();
  expect(unsubscribe).toHaveBeenCalled();
});

test("取り直しの応答が前後しても、古い応答で新しい残りを上書きしない（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  let first: (v: { lot: ReturnType<typeof dividedLot> }) => void = () => {};
  vi.mocked(fetchLot)
    .mockReturnValueOnce(new Promise((r) => (first = r))) // 初回（遅れて届く）
    .mockResolvedValueOnce({ lot: dividedLot([true, true, false, false]) }); // 合図のあとの取り直し（先に届く）
  render(<FishPage lotId={ID} />);
  await waitFor(() => expect(subscribeLotChanges).toHaveBeenCalledTimes(1));
  const onChange = vi.mocked(subscribeLotChanges).mock.calls[0][1];
  await act(async () => onChange());
  expect(await screen.findByText(/残り 2 \/ 4/)).toBeTruthy();
  // 古い取得（残り 3 / 4 の時点）が、あとから届く
  await act(async () => first({ lot: dividedLot([true, false, false, false]) }));
  expect(screen.getByText(/残り 2 \/ 4/)).toBeTruthy();
  expect(screen.queryByText(/残り 3 \/ 4/)).toBeNull();
});

test("購入のあとに取り直しが失敗しても、「購入しました」を消さない（#66）", async () => {
  vi.mocked(useNow).mockReturnValue(nowAt(0));
  localStorage.setItem("fishtech:consumer-name", "はなこ");
  vi.mocked(fetchLot).mockResolvedValue({ lot: dividedLot() });
  vi.mocked(buyPortion).mockResolvedValue({ status: "bought", price: 750, count: 1 });
  render(<FishPage lotId={ID} />);
  await screen.findByText("¥750");
  fireEvent.click(buyButton());
  expect(await screen.findByText(/で購入しました/)).toBeTruthy();

  vi.mocked(fetchLot).mockResolvedValue({
    lot: null,
    error: "通信に失敗しました。",
  });
  const onChange = vi.mocked(subscribeLotChanges).mock.calls[0][1];
  await act(async () => onChange());
  await waitFor(() => expect(fetchLot).toHaveBeenCalledTimes(2));
  expect(screen.getByText(/で購入しました/)).toBeTruthy();
  expect(screen.queryByText("通信に失敗しました。")).toBeNull(); // 出ている画面を、エラーで置き換えない
});

test("最初の取得が失敗したときは、これまでどおりエラーを出す", async () => {
  vi.mocked(fetchLot).mockResolvedValue({ lot: null, error: "読み込めませんでした。" });
  render(<FishPage lotId={ID} />);
  expect(await screen.findByText("読み込めませんでした。")).toBeTruthy();
});
