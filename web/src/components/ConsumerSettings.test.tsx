import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConsumerSettings } from "./ConsumerSettings";
import { loadConsumerName } from "@/lib/buyer";
import { REGIONS } from "@/lib/shipping";

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("名前（ニックネーム）・届け先の地域・通知の欄が出る", () => {
  render(<ConsumerSettings />);
  expect(screen.getByRole("heading", { name: "設定" })).toBeTruthy();
  expect(screen.getByLabelText("名前（ニックネーム）")).toBeTruthy();
  const region = screen.getByLabelText("届け先の地域") as HTMLSelectElement;
  expect(Array.from(region.options).map((o) => o.value)).toEqual([...REGIONS]);
  expect(screen.getByRole("group", { name: "通知" })).toBeTruthy();
});

test("名前と届け先を保存できる。売れ残りを買うときに、この値を使う（#72）", () => {
  render(<ConsumerSettings />);
  fireEvent.change(screen.getByLabelText("名前（ニックネーム）"), {
    target: { value: "  さかな太郎  " },
  });
  fireEvent.change(screen.getByLabelText("届け先の地域"), {
    target: { value: "関西" },
  });
  expect(localStorage.getItem("fishtech:consumer-name")).toBeNull(); // 保存ボタンを押すまで書かない
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  expect(screen.getByText("保存しました")).toBeTruthy();
  expect(loadConsumerName()).toBe("さかな太郎");
  expect(localStorage.getItem("fishtech:region")).toBe("関西");
  expect(localStorage.getItem("fishtech:buyer")).toBeNull(); // 業者の屋号とは別
});

test("保存した名前と地域が、次に開いたとき入っている", () => {
  localStorage.setItem("fishtech:consumer-name", "さかな太郎");
  localStorage.setItem("fishtech:region", "九州");
  render(<ConsumerSettings />);
  expect(
    (screen.getByLabelText("名前（ニックネーム）") as HTMLInputElement).value,
  ).toBe("さかな太郎");
  expect(
    (screen.getByLabelText("届け先の地域") as HTMLSelectElement).value,
  ).toBe("九州");
});

test("名前が空のままでは保存せず、エラーを出す", () => {
  render(<ConsumerSettings />);
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  expect(screen.getByText(/を入力してください/)).toBeTruthy();
  expect(localStorage.getItem("fishtech:consumer-name")).toBeNull();
});

test("保存できなかったときは、そう伝える", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  render(<ConsumerSettings />);
  fireEvent.change(screen.getByLabelText("名前（ニックネーム）"), {
    target: { value: "さかな太郎" },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  expect(screen.getByRole("alert").textContent).toContain("保存できませんでした");
});

test("通知と履歴の欄は「準備中」（見た目だけ）", () => {
  render(<ConsumerSettings />);
  expect(screen.getAllByText("準備中").length).toBe(3);
});

test("消費者版の一覧へ戻るリンクがある", () => {
  render(<ConsumerSettings />);
  expect(
    screen.getByRole("link", { name: "魚の一覧" }).getAttribute("href"),
  ).toBe("/?view=consumer");
});

test("「食べたい」を押した魚と購入履歴の欄が出る（見た目だけ）", () => {
  render(<ConsumerSettings />);
  expect(
    screen.getByRole("group", { name: "「食べたい」を押した魚" }),
  ).toBeTruthy();
  expect(screen.getByRole("group", { name: "購入履歴" })).toBeTruthy();
});
