import { expect, test } from "vitest";
import {
  DEFAULT_REGION,
  FEE_RATE,
  REGIONS,
  isRegion,
  netProceeds,
  shippingFee,
  sizeOf,
} from "./shipping";

test("量（kg）から箱の大きさを決める。25 kg を超えたら目安なし", () => {
  expect(sizeOf(0.5)).toBe(60);
  expect(sizeOf(2)).toBe(60);
  expect(sizeOf(2.1)).toBe(80);
  expect(sizeOf(10)).toBe(100);
  expect(sizeOf(25)).toBe(160);
  expect(sizeOf(25.1)).toBeNull();
  expect(sizeOf(0)).toBeNull();
  expect(sizeOf(Number.NaN)).toBeNull();
});

test("送料は量と地域で決まる。遠い地域ほど高く、重いほど高い", () => {
  const near = shippingFee(2, "北陸")!;
  const kanto = shippingFee(2, "関東")!;
  const okinawa = shippingFee(2, "沖縄")!;
  expect(near).toBeLessThan(kanto);
  expect(kanto).toBeLessThan(okinawa);
  expect(shippingFee(2, "関東")!).toBeLessThan(shippingFee(20, "関東")!);
});

test("送料の目安を出せないとき（重すぎる・量が無い）は null", () => {
  expect(shippingFee(30, "関東")).toBeNull();
  expect(shippingFee(0, "関東")).toBeNull();
});

test("既定の届け先は関東（豊洲）で、地域の一覧に入っている", () => {
  expect(DEFAULT_REGION).toBe("関東");
  expect(REGIONS).toContain(DEFAULT_REGION);
  expect(isRegion("関東")).toBe(true);
  expect(isRegion("火星")).toBe(false);
});

test("手取り＝価格−手数料（10%、1 円未満は四捨五入）−送料（出品者負担のときだけ）", () => {
  expect(FEE_RATE).toBe(0.1);
  expect(netProceeds(3000, 1200, "seller")).toEqual({
    fee: 300,
    shipping: 1200,
    net: 1500,
  });
  expect(netProceeds(3000, 1200, "buyer")).toEqual({
    fee: 300,
    shipping: 0,
    net: 2700,
  });
  expect(netProceeds(1005, 0, "seller").fee).toBe(101); // 100.5 → 101
});

test("出品者負担で送料が価格を上回ると、手取りはマイナスになる（赤字を隠さない）", () => {
  expect(netProceeds(1000, 1500, "seller").net).toBe(-600);
});
