import { expect, test } from "vitest";
import {
  DEFAULT_REGION,
  boxesOf,
  buyerFee,
  FEE_RATE,
  REGIONS,
  isRegion,
  netProceeds,
  shippingFee,
  shippingLabel,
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

test("25 kg を超える量は箱を分ける。25 kg ちょうどは 1 箱", () => {
  expect(boxesOf(25)).toEqual([160]);
  expect(boxesOf(40)).toEqual([160, 120]); // 25 kg ＋ 15 kg
  expect(boxesOf(50)).toEqual([160, 160]); // 余りなし
  expect(boxesOf(51)).toEqual([160, 160, 60]); // 余り 1 kg
  expect(boxesOf(0)).toBeNull();
  expect(boxesOf(Number.NaN)).toBeNull();
});

test("箱を分けたときの送料は、箱ごとの送料の合計", () => {
  // 関東：160 サイズ 2900＋300、120 サイズ 2200＋300（仮の運賃表）
  expect(shippingFee(40, "関東")).toBe(3200 + 2500);
  expect(shippingFee(40, "関東")).toBe(
    shippingFee(25, "関東")! + shippingFee(15, "関東")!,
  );
});

test("量が無い・正の数でないときは送料の目安なし（null）", () => {
  expect(shippingFee(0, "関東")).toBeNull();
  expect(shippingFee(-1, "関東")).toBeNull();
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

test("buyerFee：購入者負担のときだけ送料の目安を返す。出品者負担は null", () => {
  expect(buyerFee({ shipping_payer: "buyer", amount_kg: 2 }, "関東")).toBe(
    shippingFee(2, "関東"),
  );
  expect(
    buyerFee({ shipping_payer: "seller", amount_kg: 2 }, "関東"),
  ).toBeNull();
});

test("shippingLabel：出品者負担は送料込み、購入者負担は金額・箱数・地域つき", () => {
  expect(
    shippingLabel({ shipping_payer: "seller", amount_kg: 2 }, "関東"),
  ).toBe("送料込み（出品者負担）");
  const one = shippingLabel({ shipping_payer: "buyer", amount_kg: 2 }, "関東");
  expect(one).toContain("＋送料");
  expect(one).toContain("購入者負担・関東まで・仮");
  expect(one).not.toContain("箱・"); // 1 箱なら箱数は出さない
  expect(
    shippingLabel({ shipping_payer: "buyer", amount_kg: 40 }, "関東"),
  ).toContain("2 箱・購入者負担");
});
