import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LotForm } from "./LotForm";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const NOW = new Date(2026, 10, 15, 12, 0, 0);

// 屋号は設定画面で保存したもの（#72）を、出品者として使う
function setup(onSubmit = vi.fn().mockResolvedValue({}), seller = "山田水産") {
  if (seller) localStorage.setItem("fishtech:buyer", seller);
  render(<LotForm onSubmit={onSubmit} now={() => NOW} />);
  return onSubmit;
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillValid() {
  type("魚種（カタカナ）", "ノドグロ");
  type("量（kg）", "2.5");
  type("締め方", "神経締め");
  type("開始価格（円）", "5000");
  type("下限価格（円）", "3000");
  type("長さ", "15");
  type("下がり切るまで", "10");
  type("開始", "5");
}

test("全項目を入れて出品すると、期待どおりの行で 1 回だけ保存される", async () => {
  const onSubmit = setup();
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit).toHaveBeenCalledWith({
    seller: "山田水産",
    species: "ノドグロ",
    amount_kg: 2.5,
    method: "神経締め",
    origin: "石川県",
    landed_at: new Date(2026, 10, 15, 12, 0).toISOString(),
    start_price: 5000,
    floor_price: 3000,
    starts_at: new Date(NOW.getTime() + 5 * 60_000).toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    description: null,
    shipping_payer: "seller",
    portions: 1,
    photo_url: null,
    seller_boat: null,
    seller_method: null,
    seller_note: null,
    brand: null,
    seller_face_url: null,
  });
  expect(await screen.findByRole("status")).toHaveProperty(
    "textContent",
    "出品しました",
  );
});

test("入力が不正なら保存せず、項目の下にエラーを出す", () => {
  const onSubmit = setup();
  fillValid();
  type("下限価格（円）", "9000"); // 開始価格より高い
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText("下限価格は開始価格以下にしてください")).toBeTruthy();
});

test("下がり切るまでが長さより長いと保存せず、エラーを出す", () => {
  const onSubmit = setup();
  fillValid();
  type("長さ", "5");
  type("下がり切るまで", "10");
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(
    screen.getByText("下がり切るまでの時間は長さ以内にしてください"),
  ).toBeTruthy();
});

test("未入力で送信すると必須のエラーが出る", () => {
  const onSubmit = setup();
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText("魚種を入れてください")).toBeTruthy();
});

test("出品者の欄は無く、設定の屋号を 1 行で見せて、設定画面へのリンクを置く（#72）", () => {
  setup();
  expect(screen.queryByLabelText("出品者（屋号）")).toBeNull();
  expect(screen.getByText("出品者：山田水産")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "設定で変える" }).getAttribute("href"),
  ).toBe("/?view=business-settings");
});

test("設定の屋号が空なら、出品できない。設定で入れるよう伝える", () => {
  const onSubmit = setup(undefined, "");
  fillValid();
  expect(
    screen.getByRole("link", { name: "設定で入れる" }).getAttribute("href"),
  ).toBe("/?view=business-settings");
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain(
    "設定画面で直してから出品してください",
  );
});

test("以前に出品用として覚えた屋号（fishtech:seller）は、購入と共通の屋号に引き継ぐ", () => {
  localStorage.setItem("fishtech:seller", "旧屋号");
  setup(undefined, "");
  expect(screen.getByText("出品者：旧屋号")).toBeTruthy();
});

test("出品者は設定の屋号。「続けて出品」でも同じで、出品しても設定は書き換えない", async () => {
  const onSubmit = setup();
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0]).toMatchObject({ seller: "山田水産" });
  fireEvent.click(await screen.findByRole("button", { name: "続けて出品" }));
  expect(screen.getByText("出品者：山田水産")).toBeTruthy();
  expect(localStorage.getItem("fishtech:buyer")).toBe("山田水産");
  expect(localStorage.getItem("fishtech:seller")).toBeNull();
});

test("保存に失敗したらメッセージを出し、入力は消えない", async () => {
  const onSubmit = vi
    .fn()
    .mockResolvedValue({ error: "出品できませんでした（テスト）" });
  setup(onSubmit);
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(
    await screen.findByText("出品できませんでした（テスト）"),
  ).toBeTruthy();
  expect((screen.getByLabelText("魚種（カタカナ）") as HTMLInputElement).value).toBe(
    "ノドグロ",
  );
});

test("送信中はボタンが無効で、二重送信されない", async () => {
  let finish: (r: { error?: string }) => void = () => {};
  const onSubmit = vi.fn().mockReturnValue(new Promise((r) => (finish = r)));
  setup(onSubmit);
  fillValid();
  const button = screen.getByRole("button", { name: "出品する" });
  fireEvent.click(button);
  await waitFor(() =>
    expect(
      (screen.getByRole("button", { name: "送信中…" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true),
  );
  fireEvent.submit(button.closest("form")!);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  finish({});
  expect(await screen.findByRole("status")).toBeTruthy();
});

test("「続けて出品」で空のフォームに戻る", async () => {
  setup();
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  fireEvent.click(await screen.findByRole("button", { name: "続けて出品" }));
  expect((screen.getByLabelText("魚種（カタカナ）") as HTMLInputElement).value).toBe("");
});

test("説明文を入れて出品すると、前後の空白を除いた本文が保存される", async () => {
  const onSubmit = setup();
  fillValid();
  type("説明文（任意）", " 手で書いた本文 ");
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0].description).toBe("手で書いた本文");
});

test("説明文は空のままでも出品できる（description は null）", async () => {
  const onSubmit = setup();
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0].description).toBeNull();
});

test("説明文が 300 文字を超えると保存せず、エラーを出す", () => {
  const onSubmit = setup();
  fillValid();
  type("説明文（任意）", "あ".repeat(301));
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText("説明文は 300 文字以内にしてください")).toBeTruthy();
});

test("lots を渡すと、魚種を入れたときだけ需給ボードが出る（#31）", () => {
  render(<LotForm onSubmit={vi.fn()} now={() => NOW} lots={[]} />);
  expect(screen.queryByRole("region", { name: "需給ボード" })).toBeNull();
  type("魚種（カタカナ）", "ノドグロ");
  expect(screen.getByRole("region", { name: "需給ボード" })).toBeTruthy();
});

test("需給ボードの過去の水揚げは、水揚げ時刻の月で引く（#31）", () => {
  render(<LotForm onSubmit={vi.fn()} now={() => NOW} lots={[]} />);
  type("魚種（カタカナ）", "ノドグロ");
  expect(screen.getByText(/11 月の過去の水揚げ/)).toBeTruthy(); // NOW は 11 月
  type("水揚げ時刻", "2026-07-10T05:00");
  expect(screen.getByText(/7 月の過去の水揚げ/)).toBeTruthy();
});

test("lots を渡さなければ、需給ボードは出ない", () => {
  setup();
  type("魚種（カタカナ）", "ノドグロ");
  expect(screen.queryByRole("region", { name: "需給ボード" })).toBeNull();
});

// 価格の目安（#13）。同梱の prices.json（実データ）で引く。
// prices.json を再生成して数値（マイワシ 3 月 47 円/kg・4 月 70 円/kg）が変わったら、ここの期待値が落ちるのは想定内
const suggestion = () => screen.queryByRole("region", { name: "価格の目安" });

test("魚種を入れるまで、価格の目安は出ない（#13）", () => {
  setup();
  expect(suggestion()).toBeNull();
});

test("魚種・量・水揚げ時刻の月に応じて、開始・下限の目安と根拠が出る（#13）", () => {
  setup();
  type("魚種（カタカナ）", "マイワシ");
  type("量（kg）", "10");
  type("水揚げ時刻", "2026-03-10T09:00");
  const text = suggestion()?.textContent ?? "";
  expect(text).toContain("ロット全体の目安：開始 ¥611・下限 ¥376");
  expect(text).toContain("2022〜2025 年の 3 月（4 年分）");

  type("水揚げ時刻", "2026-04-10T09:00");
  expect(suggestion()?.textContent).toContain(
    "ロット全体の目安：開始 ¥910・下限 ¥560",
  );
});

test("データがない魚種は、目安を出さずにその旨を出す（#13）", () => {
  setup();
  type("魚種（カタカナ）", "ゴジラ");
  type("量（kg）", "10");
  const text = suggestion()?.textContent ?? "";
  expect(text).toContain("目安を出せません");
  expect(text).not.toContain("¥");
});

test("目安は入力欄に自動では入らない（#13）", () => {
  setup();
  type("魚種（カタカナ）", "マイワシ");
  type("量（kg）", "10");
  type("水揚げ時刻", "2026-03-10T09:00");
  expect(screen.getByLabelText("開始価格（円）")).toHaveProperty("value", "");
  expect(screen.getByLabelText("下限価格（円）")).toHaveProperty("value", "");
});

test("送料の負担を購入者にして出品すると、shipping_payer が buyer で保存され、手取りから送料を引かない", async () => {
  const onSubmit = setup();
  fillValid();
  const proceeds = screen.getByRole("region", { name: "手取りの目安" });
  expect(proceeds.textContent).toContain("を出品者が払います");
  type("送料の負担", "buyer");
  expect(proceeds.textContent).toContain("送料は購入者が払います");
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0]).toMatchObject({ shipping_payer: "buyer" });
});

test("ブランド（任意）：選択肢は「なし」と許可リストの 6 品目だけ。選ばなければ brand は null（#62）", async () => {
  const onSubmit = setup();
  fillValid();
  const select = screen.getByLabelText(/^ブランド/) as HTMLSelectElement;
  expect([...select.options].map((o) => o.textContent)).toEqual([
    "なし",
    "加能ガニ",
    "香箱ガニ",
    "天然能登寒ぶり",
    "能登とり貝",
    "輪島海女採りあわび",
    "輪島海女採りさざえ",
  ]);
  expect(select.value).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0]).toMatchObject({ brand: null });
});

test("ブランドを選んで出品すると、brand にコードが入る（#62）", async () => {
  const onSubmit = setup();
  fillValid();
  fireEvent.change(screen.getByLabelText(/^ブランド/), {
    target: { value: "wajima_sazae" },
  });
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0]).toMatchObject({ brand: "wajima_sazae" });
});

test("分ける数（#66、ADR 0007）：既定は 1 で、1〜10 の整数を入れられる。入れた数が portions に入る", async () => {
  const onSubmit = setup();
  const input = screen.getByLabelText("分ける数") as HTMLInputElement;
  expect(input.value).toBe("1");
  fillValid();
  type("分ける数", "7");
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0].portions).toBe(7);
});

test("分ける数：範囲の外・整数でない値は出品できず、エラーが出る", async () => {
  const onSubmit = setup();
  fillValid();
  for (const bad of ["0", "11", "2.5", ""]) {
    type("分ける数", bad);
    fireEvent.click(screen.getByRole("button", { name: "出品する" }));
    expect(
      await screen.findByText(/分ける数は、1〜10 の整数で入れてください/),
    ).toBeTruthy();
  }
  expect(onSubmit).not.toHaveBeenCalled();
});

test("分ける数の説明：売れ残ったら 30 分、消費者が何個でもまとめて先着で買える。業者の競りは丸ごと（#66）", () => {
  setup();
  expect(screen.getByText(/1 人で何個でもまとめて先着で買えます/)).toBeTruthy();
  expect(screen.getByText(/業者の競りは、これまでどおり丸ごと/)).toBeTruthy();
});
