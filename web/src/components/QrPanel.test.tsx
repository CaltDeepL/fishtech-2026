import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { QrPanel } from "./QrPanel";

afterEach(cleanup);

const ID = "11111111-1111-4111-8111-111111111111";
const URL_ = `https://example.test/?lot=${ID}`;

test("QR の画像と、読み取れないとき用の URL 文字列を出す", async () => {
  render(<QrPanel url={URL_} label="ノドグロ" />);
  const img = await screen.findByRole("img", { name: "ノドグロの QR コード" });
  await waitFor(() =>
    expect(img.getAttribute("src")).toMatch(/^data:image\/svg\+xml/),
  );
  expect(screen.getByText(URL_)).toBeTruthy();
});

test("QR を作れなかったら、エラーと URL の文字列を出す", async () => {
  vi.resetModules();
  vi.doMock("qrcode", () => ({
    default: { toString: () => Promise.reject(new Error("boom")) },
  }));
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { QrPanel: Failing } = await import("./QrPanel");
  render(<Failing url={URL_} label="ノドグロ" />);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByText(URL_)).toBeTruthy();
  vi.doUnmock("qrcode");
  vi.restoreAllMocks();
});
