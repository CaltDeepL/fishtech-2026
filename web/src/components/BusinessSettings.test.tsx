import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BusinessSettings } from "./BusinessSettings";
import { REGIONS } from "@/lib/shipping";

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("屋号・届け先の地域と、出品者のプロフィール（船名・漁法のこだわり・ひとこと）の欄が出る", () => {
  render(<BusinessSettings />);
  expect(screen.getByRole("heading", { name: "設定" })).toBeTruthy();
  expect(screen.getByLabelText("屋号・店名")).toBeTruthy();
  expect(screen.getByLabelText(/船名/)).toBeTruthy();
  expect(screen.getByLabelText(/漁法のこだわり/)).toBeTruthy();
  expect(screen.getByLabelText(/ひとこと/)).toBeTruthy();
  expect(screen.queryByLabelText(/締め方/)).toBeNull(); // 見た目だけの選択欄は外した（#70）
  const region = screen.getByLabelText("届け先の地域") as HTMLSelectElement;
  expect(Array.from(region.options).map((o) => o.value)).toEqual([...REGIONS]);
});

test("出品履歴と購入履歴の欄が出る（見た目だけ）", () => {
  render(<BusinessSettings />);
  expect(screen.getByRole("group", { name: "出品履歴" })).toBeTruthy();
  expect(screen.getByRole("group", { name: "購入履歴" })).toBeTruthy();
});

test("「準備中」と出て、保存ボタンは押せない", () => {
  render(<BusinessSettings />);
  expect(screen.getAllByText("準備中").length).toBeGreaterThan(0);
  const save = screen.getByRole("button", {
    name: "保存（準備中）",
  }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  const profile = screen.getByRole("button", {
    name: "プロフィールを保存",
  }) as HTMLButtonElement;
  expect(profile.disabled).toBe(false); // こちらは実際に保存される（#70）
});

test("屋号・地域は、入力しても何も保存しない（localStorage に書かない）", () => {
  const setItem = vi.spyOn(Storage.prototype, "setItem");
  render(<BusinessSettings />);
  fireEvent.change(screen.getByLabelText("屋号・店名"), {
    target: { value: "山田水産" },
  });
  fireEvent.change(screen.getByLabelText("届け先の地域"), {
    target: { value: "関西" },
  });
  expect(setItem).not.toHaveBeenCalled(); // 屋号・地域は見た目だけ。プロフィールは保存ボタンを押すまで書かない
});

test("業者版の競り画面へ戻るリンクと、体験版のお知らせがある", () => {
  render(<BusinessSettings />);
  expect(
    screen.getByRole("link", { name: "競りに戻る" }).getAttribute("href"),
  ).toBe("/?view=business");
  expect(
    screen.getByRole("complementary", { name: "体験版のお知らせ" }),
  ).toBeTruthy();
});
