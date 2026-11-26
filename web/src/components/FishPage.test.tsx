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
vi.mock("@/lib/lots", () => ({ fetchLot: vi.fn(), addWant: vi.fn() }));
vi.mock("@/lib/ask", () => ({ requestAnswer: vi.fn() }));

import { FishPage } from "./FishPage";
import { requestAnswer } from "@/lib/ask";
import { addWant, fetchLot } from "@/lib/lots";

const ID = "11111111-1111-4111-8111-111111111111";

const lot: Lot = {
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
  sold_price: null,
  sold_at: null,
  created_at: new Date().toISOString(),
  wants_count: 0,
  shipping_payer: "seller",
  photo_url: null,
};

// QR を読むのは買われたあとなので、売約済みでも開ける
const sold: Lot = {
  ...lot,
  buyer: "銀座の寿司店",
  sold_price: 4200,
  sold_at: new Date(2026, 10, 15, 6, 5).toISOString(),
};

beforeEach(() => {
  localStorage.clear();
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
  );
  expect(localStorage.getItem("fishtech:device")).toMatch(/^[0-9a-f-]{36}$/);
  const done = screen.getByRole("button", { name: "食べたい済み" });
  expect((done as HTMLButtonElement).disabled).toBe(true);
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
