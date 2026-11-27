import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BusinessSettings } from "./BusinessSettings";
import { loadBuyer } from "@/lib/buyer";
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

test("屋号と届け先を保存でき、購入と出品の両方が読む値になる（#72）", () => {
  render(<BusinessSettings />);
  fireEvent.change(screen.getByLabelText("屋号・店名"), {
    target: { value: "  山田水産  " },
  });
  fireEvent.change(screen.getByLabelText("届け先の地域"), {
    target: { value: "関西" },
  });
  expect(localStorage.getItem("fishtech:buyer")).toBeNull(); // 保存ボタンを押すまで書かない
  fireEvent.click(screen.getAllByRole("button", { name: "保存" })[0]);
  expect(screen.getByText("保存しました")).toBeTruthy();
  expect(localStorage.getItem("fishtech:buyer")).toBe("山田水産");
  expect(localStorage.getItem("fishtech:region")).toBe("関西");
  expect(loadBuyer()).toBe("山田水産");
});

test("保存した屋号と地域が、次に開いたとき入っている", () => {
  localStorage.setItem("fishtech:buyer", "山田水産");
  localStorage.setItem("fishtech:region", "九州");
  render(<BusinessSettings />);
  expect((screen.getByLabelText("屋号・店名") as HTMLInputElement).value).toBe(
    "山田水産",
  );
  expect(
    (screen.getByLabelText("届け先の地域") as HTMLSelectElement).value,
  ).toBe("九州");
});

test("屋号が空のままでは保存せず、エラーを出す", () => {
  render(<BusinessSettings />);
  fireEvent.click(screen.getAllByRole("button", { name: "保存" })[0]);
  expect(screen.getByText("屋号・店名を入力してください")).toBeTruthy();
  expect(localStorage.getItem("fishtech:buyer")).toBeNull();
  expect(screen.queryByText("保存しました")).toBeNull();
});

test("保存できなかったときは、そう伝える", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  render(<BusinessSettings />);
  fireEvent.change(screen.getByLabelText("屋号・店名"), {
    target: { value: "山田水産" },
  });
  fireEvent.click(screen.getAllByRole("button", { name: "保存" })[0]);
  expect(screen.getByRole("alert").textContent).toContain("保存できませんでした");
});

test("履歴の欄だけが「準備中」。プロフィールは保存できる（#70）", () => {
  render(<BusinessSettings />);
  expect(screen.getAllByText("準備中").length).toBe(2);
  const profile = screen.getByRole("button", {
    name: "プロフィールを保存",
  }) as HTMLButtonElement;
  expect(profile.disabled).toBe(false);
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
