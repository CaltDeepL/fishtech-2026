import { expect, test } from "vitest";
import { grams, kg, pricePer100g } from "./format";

test("100g あたりの目安は、値段を量（kg）の 10 倍で割って円に丸める", () => {
  expect(pricePer100g(3000, 2.5)).toBe(120);
  expect(pricePer100g(3000, 1)).toBe(300);
  expect(pricePer100g(3000, 40)).toBe(8); // 7.5 → 8（四捨五入）
  expect(pricePer100g(1000, 3)).toBe(33); // 33.3… → 33
});

test("量が 0 以下・数でないときは、目安を出さない（null）", () => {
  expect(pricePer100g(3000, 0)).toBeNull();
  expect(pricePer100g(3000, -1)).toBeNull();
  expect(pricePer100g(3000, Number.NaN)).toBeNull();
  expect(pricePer100g(3000, Number.POSITIVE_INFINITY)).toBeNull();
});

test("kg は小数 1 桁までで「kg」を付ける", () => {
  expect(kg(2.5)).toBe("2.5 kg");
  expect(kg(40)).toBe("40 kg");
});

test("grams は kg を g に直し、四捨五入して「g」を付ける（小分けの量。#66）", () => {
  expect(grams(0.625)).toBe("625g");
  expect(grams(0.5)).toBe("500g");
  expect(grams(2.5)).toBe("2,500g");
  expect(grams(0.0004)).toBe("0g");
});
