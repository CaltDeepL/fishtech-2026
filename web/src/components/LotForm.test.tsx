import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LotForm, type Props } from "./LotForm";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const NOW = new Date(2026, 10, 15, 12, 0, 0);

function setup(
  onSubmit = vi.fn().mockResolvedValue({}),
  onDraft: Props["onDraft"] = vi
    .fn()
    .mockResolvedValue({ text: "下書きの文", source: "gemini" }),
) {
  render(<LotForm onSubmit={onSubmit} onDraft={onDraft} now={() => NOW} />);
  return onSubmit;
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillValid() {
  type("出品者（屋号）", "山田水産");
  type("魚種", "ノドグロ");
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
  expect(screen.getByText("出品者（屋号）を入れてください")).toBeTruthy();
});

test("出品できたら出品者を覚え、次回の初期値と「続けて出品」に使う", async () => {
  setup();
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  fireEvent.click(await screen.findByRole("button", { name: "続けて出品" }));
  expect(
    (screen.getByLabelText("出品者（屋号）") as HTMLInputElement).value,
  ).toBe("山田水産");
  expect(localStorage.getItem("fishtech:seller")).toBe("山田水産");

  cleanup();
  setup();
  expect(
    (screen.getByLabelText("出品者（屋号）") as HTMLInputElement).value,
  ).toBe("山田水産");
});

test("出品に失敗したときは、出品者を覚えない", async () => {
  setup(vi.fn().mockResolvedValue({ error: "失敗（テスト）" }));
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await screen.findByText("失敗（テスト）");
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
  expect((screen.getByLabelText("魚種") as HTMLInputElement).value).toBe(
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
  expect((screen.getByLabelText("魚種") as HTMLInputElement).value).toBe("");
});

const description = () =>
  (screen.getByLabelText("説明文") as HTMLTextAreaElement).value;

test("「下書きを作る」で説明文の欄が埋まり、押しただけでは出品されない", async () => {
  const onDraft = vi
    .fn()
    .mockResolvedValue({ text: "下書きの文", source: "gemini" });
  const onSubmit = setup(undefined, onDraft);
  type("魚種", "ノドグロ");
  type("締め方", "神経締め");
  fireEvent.click(screen.getByRole("button", { name: "下書きを作る" }));
  await waitFor(() => expect(description()).toBe("下書きの文"));
  expect(onDraft).toHaveBeenCalledWith({
    species: "ノドグロ",
    method: "神経締め",
    origin: "石川県",
  });
  expect(onSubmit).not.toHaveBeenCalled();
});

test("下書きを直して出品すると、直した本文が保存される", async () => {
  const onSubmit = setup();
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "下書きを作る" }));
  await waitFor(() => expect(description()).toBe("下書きの文"));
  type("説明文", "直した本文");
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0].description).toBe("直した本文");
});

test("魚種が空のままなら下書きを作らず、魚種のエラーを出す", () => {
  const onDraft = vi.fn();
  setup(undefined, onDraft);
  fireEvent.click(screen.getByRole("button", { name: "下書きを作る" }));
  expect(onDraft).not.toHaveBeenCalled();
  expect(screen.getByText("魚種を入れてください")).toBeTruthy();
});

test("説明文が入っているときは、確認してから上書きする", async () => {
  const confirm = vi.spyOn(window, "confirm");
  setup();
  type("魚種", "ノドグロ");
  type("説明文", "自分で書いた本文");

  confirm.mockReturnValueOnce(false);
  fireEvent.click(screen.getByRole("button", { name: "下書きを作る" }));
  expect(description()).toBe("自分で書いた本文");

  confirm.mockReturnValueOnce(true);
  fireEvent.click(screen.getByRole("button", { name: "下書きを作る" }));
  await waitFor(() => expect(description()).toBe("下書きの文"));
  confirm.mockRestore();
});

test("下書きの生成中はボタンが無効で、二重に呼ばれない", async () => {
  let finish: (r: { text: string; source: "gemini" }) => void = () => {};
  const onDraft = vi.fn().mockReturnValue(new Promise((r) => (finish = r)));
  setup(undefined, onDraft);
  type("魚種", "ノドグロ");
  const button = screen.getByRole("button", { name: "下書きを作る" });
  fireEvent.click(button);
  await waitFor(() =>
    expect((screen.getByRole("button", { name: /下書き/ }) as HTMLButtonElement).disabled).toBe(true),
  );
  fireEvent.click(button);
  expect(onDraft).toHaveBeenCalledTimes(1);
  finish({ text: "下書きの文", source: "gemini" });
  await waitFor(() => expect(description()).toBe("下書きの文"));
});

test("下書きに失敗してもメッセージを出すだけで、説明文を手で入れて出品できる", async () => {
  const onDraft = vi.fn().mockResolvedValue({ error: "下書きを作れませんでした（テスト）" });
  const onSubmit = setup(undefined, onDraft);
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "下書きを作る" }));
  expect(await screen.findByText("下書きを作れませんでした（テスト）")).toBeTruthy();
  type("説明文", "手で書いた本文");
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0].description).toBe("手で書いた本文");
});

test("魚種が 20 文字を超えると、下書きは作らず理由を出す", () => {
  const onDraft = vi.fn();
  setup(undefined, onDraft);
  type("魚種", "あ".repeat(21));
  fireEvent.click(screen.getByRole("button", { name: "下書きを作る" }));
  expect(onDraft).not.toHaveBeenCalled();
  expect(screen.getByText("下書きを作るには 20 文字以内にしてください")).toBeTruthy();
});

test("下書きの生成中は、説明文の欄を触れない", async () => {
  let finish: (r: { text: string; source: "gemini" }) => void = () => {};
  const onDraft = vi.fn().mockReturnValue(new Promise((r) => (finish = r)));
  setup(undefined, onDraft);
  type("魚種", "ノドグロ");
  fireEvent.click(screen.getByRole("button", { name: "下書きを作る" }));
  await waitFor(() =>
    expect((screen.getByLabelText("説明文") as HTMLTextAreaElement).disabled).toBe(true),
  );
  finish({ text: "下書きの文", source: "gemini" });
  await waitFor(() =>
    expect((screen.getByLabelText("説明文") as HTMLTextAreaElement).disabled).toBe(false),
  );
});

test("説明文が 300 文字を超えると保存せず、エラーを出す", () => {
  const onSubmit = setup();
  fillValid();
  type("説明文", "あ".repeat(301));
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText("説明文は 300 文字以内にしてください")).toBeTruthy();
});
