import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Proceeds } from "./Proceeds";

afterEach(cleanup);

const region = () => screen.getByRole("region", { name: "手取りの目安" });

// 2.5 kg・関東 → 80 サイズ 1600 円＋関東 300 円 = 送料 1,900 円（仮の運賃表）
test("出品者負担なら、開始・下限それぞれの手取り（価格−手数料−送料）が出る", () => {
  render(
    <Proceeds
      amountKg="2.5"
      startPrice="5000"
      floorPrice="3000"
      payer="seller"
    />,
  );
  const text = region().textContent ?? "";
  expect(text).toContain("送料 ¥1,900");
  expect(text).toContain("開始 ¥2,600"); // 5000 − 500 − 1900
  expect(text).toContain("下限 ¥800"); // 3000 − 300 − 1900
  expect(text).toContain("仮の値");
  expect(text).toContain("関東");
});

test("出品者負担で、下限価格の手取りが送料を下回ると注意が出る", () => {
  render(
    <Proceeds
      amountKg="2.5"
      startPrice="5000"
      floorPrice="3000"
      payer="seller"
    />,
  );
  expect(region().textContent).toContain("運送費に見合いません");
});

test("手取りが送料以上なら注意は出ない", () => {
  render(
    <Proceeds
      amountKg="2.5"
      startPrice="9000"
      floorPrice="8000"
      payer="seller"
    />,
  );
  expect(region().textContent).not.toContain("運送費に見合いません");
});

test("購入者負担なら、手取りから送料を引かず、送料は買い手が払うと出る", () => {
  render(
    <Proceeds
      amountKg="2.5"
      startPrice="5000"
      floorPrice="3000"
      payer="buyer"
    />,
  );
  const text = region().textContent ?? "";
  expect(text).toContain("開始 ¥4,500");
  expect(text).toContain("下限 ¥2,700");
  expect(text).toContain("送料は購入者が払います");
  expect(text).not.toContain("運送費に見合いません");
});

test("量が無い・重すぎるときは送料の目安なしと出し、手取りは手数料だけ引く", () => {
  render(
    <Proceeds
      amountKg="30"
      startPrice="5000"
      floorPrice="3000"
      payer="seller"
    />,
  );
  const text = region().textContent ?? "";
  expect(text).toContain("送料の目安を出せません");
  expect(text).toContain("開始 ¥4,500");
});

test("価格がまだ入っていなければ何も出さない", () => {
  const { container } = render(
    <Proceeds amountKg="2.5" startPrice="" floorPrice="" payer="seller" />,
  );
  expect(container.innerHTML).toBe("");
});

test("下限の手取りが送料とちょうど同じなら注意は出ない（下回るときだけ出す）", () => {
  // 2.5 kg・関東 → 送料 1,900 円。下限 4,222 円 → 手数料 422 円 → 手取り 1,900 円
  render(
    <Proceeds
      amountKg="2.5"
      startPrice="9000"
      floorPrice="4222"
      payer="seller"
    />,
  );
  const text = region().textContent ?? "";
  expect(text).toContain("下限 ¥1,900");
  expect(text).not.toContain("運送費に見合いません");
});
