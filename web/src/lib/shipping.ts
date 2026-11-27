import { yen } from "./format.ts";
// 送料と手取りの目安（#44）。運賃表と手数料率は仮の値で、実在の運送会社の料金そのものではない。
// DAY2 の聞き取りで直すときは、このファイルの値だけを直す。画面の文言もこの値から作る

export const FEE_RATE = 0.1; // 販売手数料（仮）

export type ShippingPayer = "seller" | "buyer";
export const SHIPPING_PAYERS: { value: ShippingPayer; label: string }[] = [
  { value: "seller", label: "出品者（送料込み）" },
  { value: "buyer", label: "購入者（着払い）" },
];
export const isShippingPayer = (s: string): s is ShippingPayer =>
  s === "seller" || s === "buyer";

// 届け先の地域。発送はいつも石川（北陸）から
export const REGIONS = [
  "北陸",
  "中部",
  "関西",
  "関東",
  "東北",
  "中国・四国",
  "九州",
  "北海道",
  "沖縄",
] as const;
export type Region = (typeof REGIONS)[number];
export const DEFAULT_REGION: Region = "関東"; // 豊洲
export const isRegion = (s: string): s is Region =>
  (REGIONS as readonly string[]).includes(s);
// 画面に出す名前。既定の関東には、届け先が豊洲だと添える
export const regionLabel = (r: Region): string =>
  r === "関東" ? "関東（豊洲）" : r;

// 量（kg）の上限ごとの箱の大きさ。25 kg を超える量は boxesOf で箱を分ける
const SIZES: { maxKg: number; size: number }[] = [
  { maxKg: 2, size: 60 },
  { maxKg: 5, size: 80 },
  { maxKg: 10, size: 100 },
  { maxKg: 15, size: 120 },
  { maxKg: 20, size: 140 },
  { maxKg: 25, size: 160 },
];

// 石川発・クール便込みの仮の運賃（円）。近場（北陸）の基本料金に、地域ごとの加算を足す
const BASE_BY_SIZE: Record<number, number> = {
  60: 1300,
  80: 1600,
  100: 1900,
  120: 2200,
  140: 2500,
  160: 2900,
};
const ADD_BY_REGION: Record<Region, number> = {
  北陸: 0,
  中部: 100,
  関西: 100,
  関東: 300,
  東北: 500,
  "中国・四国": 400,
  九州: 700,
  北海道: 1200,
  沖縄: 1800,
};

export function sizeOf(kg: number): number | null {
  if (!Number.isFinite(kg) || kg <= 0) return null;
  return SIZES.find((s) => kg <= s.maxKg)?.size ?? null;
}

export const BOX_MAX_KG = SIZES[SIZES.length - 1].maxKg; // 1 箱に入る上限（25 kg）

// 1 箱に入らない量は、25 kg の箱に詰めてから残りを 1 箱にする（例：40 kg → 160 サイズ＋120 サイズ）。
// 量が正の数でなければ null
export function boxesOf(kg: number): number[] | null {
  if (!Number.isFinite(kg) || kg <= 0) return null;
  const full = Math.floor(kg / BOX_MAX_KG);
  const rest = kg - full * BOX_MAX_KG;
  const top = SIZES[SIZES.length - 1].size;
  const boxes: number[] = Array.from({ length: full }, () => top);
  if (rest > 0) boxes.push(sizeOf(rest) as number); // rest は 0〜25 kg なので必ず箱が決まる
  return boxes;
}

// 箱ごとの送料の合計。量が正の数でなければ null
export function shippingFee(kg: number, region: Region): number | null {
  const boxes = boxesOf(kg);
  if (boxes === null) return null;
  return boxes.reduce(
    (sum, size) => sum + BASE_BY_SIZE[size] + ADD_BY_REGION[region],
    0,
  );
}

export type Proceeds = { fee: number; shipping: number; net: number };

// 手取り ＝ 価格 − 手数料 − 送料（出品者負担のときだけ）。赤字ならマイナスのまま返す
export function netProceeds(
  price: number,
  shipping: number,
  payer: ShippingPayer,
): Proceeds {
  const fee = Math.round(price * FEE_RATE);
  const paid = payer === "seller" ? shipping : 0;
  return { fee, shipping: paid, net: price - fee - paid };
}

type ShippingTarget = { shipping_payer: ShippingPayer; amount_kg: number };

// 購入者が別に払う送料の目安。出品者負担（送料込み）と、目安が出せないときは null（#44。請求も記録もしない）
export function buyerFee(lot: ShippingTarget, region: Region): number | null {
  return lot.shipping_payer === "buyer"
    ? shippingFee(lot.amount_kg, region)
    : null;
}

// 購入者負担なら「＋送料 ¥X（箱数・購入者負担・地域まで・仮）」、出品者負担なら「送料込み」。運賃は仮の値。
// 業者版の一覧（LotList）と消費者版の魚のページ（FishPage）で同じ文言を使う
export function shippingLabel(lot: ShippingTarget, region: Region): string {
  if (lot.shipping_payer !== "buyer") return "送料込み（出品者負担）";
  const fee = shippingFee(lot.amount_kg, region);
  const count = boxesOf(lot.amount_kg)?.length ?? 0;
  const boxes = count > 1 ? `${count} 箱・` : ""; // 25 kg を超えると箱を分ける
  return fee === null
    ? `＋送料（購入者負担・${region}までの目安なし）`
    : `＋送料 ${yen(fee)}（${boxes}購入者負担・${region}まで・仮）`;
}
