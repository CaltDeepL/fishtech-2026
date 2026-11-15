import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: null })); // 手元の .env.local に左右されないように

import App from "./App";

afterEach(cleanup);

test("見出しが出て、接続先が未設定なら案内が出る", () => {
  render(<App />);
  expect(
    screen.getByRole("heading", { level: 1, name: "FishTech 競り下げ" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("heading", { level: 2, name: "出品する" }),
  ).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("接続先が未設定");
});
