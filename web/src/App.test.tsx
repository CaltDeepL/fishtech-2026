import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import App from "./App";

afterEach(cleanup);

test("見出しと shadcn のボタンが描画される", () => {
  render(<App />);
  expect(
    screen.getByRole("heading", { level: 1, name: "FishTech 競り下げ" }),
  ).toBeTruthy();
  const button = screen.getByRole("button", { name: "はじめる" });
  expect(button.getAttribute("data-slot")).toBe("button");
});
