import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { QrPanel } from "./QrDialog";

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
