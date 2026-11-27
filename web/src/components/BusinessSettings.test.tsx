import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BusinessSettings } from "./BusinessSettings";
import { METHODS } from "@/lib/lot";
import { REGIONS } from "@/lib/shipping";

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("屋号・出品者プロフィールの既定値（船名・締め方）・届け先の地域の欄が出る", () => {
  render(<BusinessSettings />);
  expect(screen.getByRole("heading", { name: "設定" })).toBeTruthy();
  expect(screen.getByLabelText("屋号・店名")).toBeTruthy();
  expect(screen.getByLabelText(/船名/)).toBeTruthy();
  const method = screen.getByLabelText(/締め方/) as HTMLSelectElement;
  expect(Array.from(method.options).map((o) => o.value)).toEqual(
    expect.arrayContaining([...METHODS]),
  );
  expect(screen.getByLabelText(/ひとこと/)).toBeTruthy();
  const region = screen.getByLabelText("届け先の地域") as HTMLSelectElement;
  expect(Array.from(region.options).map((o) => o.value)).toEqual([...REGIONS]);
});

test("「準備中」と出て、保存ボタンは押せない", () => {
  render(<BusinessSettings />);
  expect(screen.getAllByText("準備中").length).toBeGreaterThan(0);
  const save = screen.getByRole("button", { name: /保存/ }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
});

test("入力しても何も保存しない（localStorage に書かない）", () => {
  const setItem = vi.spyOn(Storage.prototype, "setItem");
  render(<BusinessSettings />);
  fireEvent.change(screen.getByLabelText("屋号・店名"), {
    target: { value: "山田水産" },
  });
  fireEvent.change(screen.getByLabelText(/船名/), {
    target: { value: "第三みなと丸" },
  });
  expect(setItem).not.toHaveBeenCalled();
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
