import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LotPhoto } from "./LotPhoto";

const BASE = "https://abcdefgh.supabase.co";
const URL_OK = `${BASE}/storage/v1/object/public/lot-photos/22222222-2222-4222-8222-222222222222.jpg`;

beforeEach(() => vi.stubEnv("VITE_SUPABASE_URL", BASE));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

test("自分の Storage の写真は、魚種を alt にして出す（遅延読み込み）", () => {
  render(<LotPhoto url={URL_OK} alt="ノドグロ" />);
  const img = screen.getByRole("img", { name: "ノドグロ" });
  expect(img.getAttribute("src")).toBe(URL_OK);
  expect(img.getAttribute("loading")).toBe("lazy");
});

test("url が null なら何も出さない（写真なしの出品は今までどおり）", () => {
  const { container } = render(<LotPhoto url={null} alt="ノドグロ" />);
  expect(container.firstChild).toBeNull();
});

test.each([
  ["外部の URL", "https://evil.example/a.jpg"],
  ["javascript:", "javascript:alert(1)"],
  ["別のバケット", `${BASE}/storage/v1/object/public/other/22222222-2222-4222-8222-222222222222.jpg`],
])("%s は出さない", (_n, url) => {
  const { container } = render(<LotPhoto url={url} alt="ノドグロ" />);
  expect(container.firstChild).toBeNull();
});

test("接続先が未設定なら出さない", () => {
  vi.stubEnv("VITE_SUPABASE_URL", "");
  const { container } = render(<LotPhoto url={URL_OK} alt="ノドグロ" />);
  expect(container.firstChild).toBeNull();
});

test("読み込みに失敗したら、壊れた画像を残さず消す", () => {
  const { container } = render(<LotPhoto url={URL_OK} alt="ノドグロ" />);
  fireEvent.error(screen.getByRole("img", { name: "ノドグロ" }));
  expect(container.firstChild).toBeNull();
});
