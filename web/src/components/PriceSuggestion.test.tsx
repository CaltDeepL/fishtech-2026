import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { PastPrice, PriceLookup } from "@/lib/prices";
import { PriceSuggestion } from "./PriceSuggestion";

afterEach(cleanup);

const past: PastPrice = {
  yenPerKg: 1000,
  totalKg: 5000,
  years: 3,
  period: [2022, 2025],
};
const found: PriceLookup = () => past;
const missing: PriceLookup = () => null;

const region = () => screen.getByRole("region", { name: "価格の目安" });

test("魚種が空なら何も出さない", () => {
  const { container } = render(
    <PriceSuggestion species="  " month={3} amountKg="10" lookup={found} />,
  );
  expect(container.innerHTML).toBe("");
});

test("データがない魚種は、目安を出さずにその旨を出す（金額は出ない）", () => {
  render(
    <PriceSuggestion
      species="ゴジラ"
      month={3}
      amountKg="10"
      lookup={missing}
    />,
  );
  expect(region().textContent).toContain(
    "ゴジラの 3 月は過去の水揚げデータがないため、目安を出せません",
  );
  expect(region().textContent).not.toContain("¥");
});

test("量が未入力なら、1kg あたりの目安と根拠を出し、量を入れるよう案内する", () => {
  render(
    <PriceSuggestion species="マイワシ" month={3} amountKg="" lookup={found} />,
  );
  const text = region().textContent;
  expect(text).toContain("開始 ¥1,300/kg");
  expect(text).toContain("下限 ¥800/kg");
  expect(text).toContain("量（kg）を入れると、ロット全体の目安が出ます");
  expect(text).toContain("2022〜2025 年の 3 月（3 年分）");
  expect(text).toContain("数量加重平均 ¥1,000/kg");
  expect(text).toContain("1.3 倍");
  expect(text).toContain("0.8 倍");
  expect(text).toContain("同じ期間の水揚げ量：合計 5,000 kg");
  expect(text).toContain("豊洲での売値ではありません");
});

test("量が不正（0・文字）でも、ロット全体は出さない", () => {
  for (const amount of ["0", "abc", "-2", "1e3", "0x10", ".5"]) {
    render(
      <PriceSuggestion
        species="マイワシ"
        month={3}
        amountKg={amount}
        lookup={found}
      />,
    );
    expect(region().textContent).toContain("量（kg）を入れると");
    expect(region().textContent).not.toContain("ロット全体の目安：");
    cleanup();
  }
});

test("量があれば、ロット全体の開始・下限の目安を出す", () => {
  render(
    <PriceSuggestion
      species="マイワシ"
      month={3}
      amountKg="2.5"
      lookup={found}
    />,
  );
  const text = region().textContent;
  expect(text).toContain("ロット全体の目安：開始 ¥3,250・下限 ¥2,000");
  expect(text).toContain("開始 ¥1,300/kg");
  expect(text).not.toContain("量（kg）を入れると");
});

test("月と魚種を変えると、引き直した結果になる", () => {
  const lookup: PriceLookup = (s, m) =>
    s === "マイワシ" && m === 3 ? past : null;
  const { rerender } = render(
    <PriceSuggestion
      species="マイワシ"
      month={3}
      amountKg="1"
      lookup={lookup}
    />,
  );
  expect(region().textContent).toContain("ロット全体の目安");
  rerender(
    <PriceSuggestion
      species="マイワシ"
      month={4}
      amountKg="1"
      lookup={lookup}
    />,
  );
  expect(region().textContent).toContain(
    "マイワシの 4 月は過去の水揚げデータがない",
  );
});
