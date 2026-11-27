import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConsumerSettings } from "./ConsumerSettings";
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

test("「準備中」と出て、保存ボタンは押せない", () => {
  render(<ConsumerSettings />);
  expect(screen.getAllByText("準備中").length).toBeGreaterThan(0);
  const save = screen.getByRole("button", { name: /保存/ }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
});

test("入力しても何も保存しない（localStorage に書かない）", () => {
  const setItem = vi.spyOn(Storage.prototype, "setItem");
  render(<ConsumerSettings />);
  fireEvent.change(screen.getByLabelText("名前（ニックネーム）"), {
    target: { value: "さかな太郎" },
  });
  fireEvent.change(screen.getByLabelText("届け先の地域"), {
    target: { value: "関西" },
  });
  expect(setItem).not.toHaveBeenCalled();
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
