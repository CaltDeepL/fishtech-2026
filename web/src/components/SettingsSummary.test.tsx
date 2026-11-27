import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { SettingsSummary } from "./SettingsSummary";

afterEach(cleanup);

test("中身と、設定画面へのリンクを出す", () => {
  render(
    <SettingsSummary href="/?view=x" linkLabel="設定で変える">
      山田水産
    </SettingsSummary>,
  );
  expect(screen.getByText("山田水産")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "設定で変える" }).getAttribute("href"),
  ).toBe("/?view=x");
});

test("warn のときは、危険の色で出す", () => {
  const { container } = render(
    <SettingsSummary href="/" linkLabel="設定で入れる" warn>
      まだです
    </SettingsSummary>,
  );
  expect(container.firstElementChild?.className).toContain("destructive");
});
