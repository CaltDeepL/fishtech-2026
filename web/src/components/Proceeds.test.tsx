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

test("出品者負担で、下限価格の手取りがマイナス（赤字）なら注意が出る", () => {
  // 2.5 kg・関東 → 送料 1,900 円。下限 2,000 円 → 2000 − 200 − 1900 = −100 円
  render(
    <Proceeds
      amountKg="2.5"
      startPrice="5000"
      floorPrice="2000"
      payer="seller"
    />,
  );
  const text = region().textContent ?? "";
  expect(text).toContain("下限 −¥100");
  expect(text).toContain("赤字");
  expect(text).toContain("運送費に見合いません");
});

test("手取りが送料より少なくても、黒字なら注意は出ない", () => {
  // 下限 3,000 円 → 3000 − 300 − 1900 = 800 円（送料より少ないが黒字）
  render(
    <Proceeds
      amountKg="2.5"
      startPrice="5000"
      floorPrice="3000"
      payer="seller"
    />,
  );
  expect(region().textContent).toContain("下限 ¥800");
  expect(region().textContent).not.toContain("運送費に見合いません");
});

test("手取りが十分あれば注意は出ない", () => {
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

test("量が無いときは送料の目安が出ないと出し、手取りは手数料だけ引く", () => {
  render(
    <Proceeds amountKg="" startPrice="5000" floorPrice="3000" payer="seller" />,
  );
  const text = region().textContent ?? "";
  expect(text).toContain("量（kg）を入れると、送料の目安が出ます");
  expect(text).toContain("開始 ¥4,500");
});

test("25 kg を超える量は箱を分けて送料を足し、箱の数も出す", () => {
  // 40 kg・関東 → 160 サイズ 3,200 円＋120 サイズ 2,500 円 = 5,700 円（仮の運賃表）
  render(
    <Proceeds
      amountKg="40"
      startPrice="80000"
      floorPrice="50000"
      payer="seller"
    />,
  );
  const text = region().textContent ?? "";
  expect(text).toContain("送料 ¥5,700（2 箱・届け先が関東（豊洲）の場合）");
  expect(text).toContain("開始 ¥66,300"); // 80000 − 8000 − 5700
  expect(text).toContain("下限 ¥39,300"); // 50000 − 5000 − 5700
});

test("1 箱に収まるときは箱の数を出さない", () => {
  render(
    <Proceeds
      amountKg="25"
      startPrice="9000"
      floorPrice="8000"
      payer="seller"
    />,
  );
  expect(region().textContent).not.toContain("箱・");
});

test("価格がまだ入っていなければ何も出さない", () => {
  const { container } = render(
    <Proceeds amountKg="2.5" startPrice="" floorPrice="" payer="seller" />,
  );
  expect(container.innerHTML).toBe("");
});

test("下限の手取りがちょうど 0 円なら注意は出ない（マイナスのときだけ出す）", () => {
  // 2.5 kg・関東 → 送料 1,900 円。下限 2,111 円 → 手数料 211 円 → 手取り 0 円
  render(
    <Proceeds
      amountKg="2.5"
      startPrice="9000"
      floorPrice="2111"
      payer="seller"
    />,
  );
  const text = region().textContent ?? "";
  expect(text).toContain("下限 ¥0");
  expect(text).not.toContain("運送費に見合いません");
});
