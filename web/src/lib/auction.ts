import type { BrandCode } from "./brand.ts";
import type { Region, ShippingPayer } from "./shipping.ts";
import type { ReasonCounts } from "./wantReason.ts";
// lots の 1 行（select("*") の結果）に、「食べたい」の件数（端末数）を足したもの（fetchLots）
export type Lot = {
  id: string;
  seller: string;
  species: string;
  amount_kg: number;
  method: string;
  origin: string;
  landed_at: string;
  start_price: number;
  floor_price: number;
  starts_at: string;
  duration_sec: number;
  decline_sec: number;
  description: string | null; // 出品者が直した説明文。無ければ null
  shipping_payer: ShippingPayer; // 送料の負担者（#44）。既存の行は seller
  portions: number; // 売れ残ったときの小分けの数（#66）。1・2・4。出品後は書き換えられない
  photo_url: string | null; // 出品の写真の公開 URL（#47）。無ければ null
  brand: BrandCode | null; // 出品者が選んだブランド（#62）。任意で、無ければ null。出品後は書き換えられない
  seller_boat: string | null; // 出品者のプロフィール（#51）。すべて任意で、無ければ null。出品後は書き換えられない
  seller_method: string | null; // 漁法のこだわり
  seller_note: string | null; // ひとこと
  seller_face_url: string | null; // 顔写真の公開 URL
  buyer: string | null;
  buyer_kind: BuyerKind; // 0010 の列。消費者の購入は小分けの行へ移したので（0015）、画面はもう読まない。lots の購入は業者だけ
  buyer_region: Region | null; // 買い手の届け先の地域（#48）。0009 より前の購入と、地域を送らない購入は null
  sold_price: number | null;
  sold_at: string | null;
  created_at: string;
  lot_portions: LotPortion[]; // 小分けの行（#66）。出品の 2 段目に失敗したロットは空。買い手と値段は読まない
  wants_count: number;
  wants_by_reason: ReasonCounts; // 「食べたい」の理由ごとの数（#50）。理由なしは含めない（wants_count には入る）
};

export type BuyerKind = "business" | "consumer";

// 小分けの 1 つ（lot_portions の行。#66）。画面が要る列だけ。買い手の名前・値段は読まない
export type LotPortion = { id: string; no: number; sold_at: string | null };

// 小分けの持ち方：分ける数と、その行。lots の埋め込み（select("..., lot_portions(id, no, sold_at)")）で読む
export type PortionState = Pick<Lot, "portions" | "lot_portions">;

// 1 つの値段 = ceil(下限価格 ÷ 分ける数)。円未満は切り上げ。
// supabase/migrations/0015_lot_portions.sql の lot_portions_buy の with check（sold_price）と同じ。変えるときは両方を直す
export function portionPrice(floorPrice: number, portions: number): number {
  return Math.ceil(floorPrice / portions);
}

// 1 つの量（kg）。表示だけで、DB には持たない
export function portionKg(amountKg: number, portions: number): number {
  return amountKg / portions;
}

export function remainingPortions(rows: LotPortion[]): number {
  return rows.filter((p) => p.sold_at === null).length;
}

// 小分けが 1 つ以上あり、全部売れている。行が 0 件のロット（2 段目に失敗したもの）は「全部売れた」ではない
export function portionsAllSold(rows: LotPortion[]): boolean {
  return rows.length > 0 && remainingPortions(rows) === 0;
}

// 消費者版に渡す列だけ。値段・購入者・購入の状態は含めない
export type FishInfo = Pick<
  Lot,
  | "id"
  | "seller"
  | "species"
  | "method"
  | "origin"
  | "landed_at"
  | "description"
  | "photo_url"
>;

// 出品者のプロフィール（#51）の列。一覧と魚のページに出す
export type SellerProfileInfo = Pick<
  Lot,
  | "seller_boat"
  | "seller_method"
  | "seller_note"
  | "seller_face_url"
>;

// 「食べたい」を押した魚（#48）。魚の情報に、売れ先（買い手の屋号と届け先の地域）と売れた時刻を足す。値段は持たない
// 消費者が買った分は、小分けの行（lot_portions）に持つ（#66）。名前は読まず、売れた数だけで「売れました」を決める（deliveryNote）。
// starts_at・duration_sec は、売れ残りを買える残り時間（consumerOffer）を出すため
export type WantedFish = FishInfo &
  Pick<
    Lot,
    | "buyer"
    | "buyer_region"
    | "sold_at"
    | "starts_at"
    | "duration_sec"
  > &
  PortionState; // 小分けの残り（#66）。「いま買える」の判定に使う

// 消費者版の一覧の 1 件。魚の情報と、「食べたい」の件数・出品時刻、「いま買える」の判定に要る時刻と売約の有無だけ
// （値段・購入者は持たない）
export type FishCard = FishInfo &
  SellerProfileInfo &
  Pick<
    Lot,
    | "brand"
    | "amount_kg" // 魚の量（#65）。一覧に出す
    | "wants_count"
    | "created_at"
    | "starts_at"
    | "duration_sec"
    | "sold_at"
  > &
  PortionState; // 小分けの残り（#66）。「いま買える」の判定に使う

// 消費者版の魚のページ（#49）。魚の情報に、売れ残りを買うのに要る列（下限価格・時刻・送料の目安に使う量と負担者）を足す。
// 値段を出すのは、consumerOffer が "open" のときだけ（画面側の約束。DB は誰でも読める：ADR 0001）
export type FishOffer = FishInfo &
  SellerProfileInfo &
  Pick<
    Lot,
    | "starts_at"
    | "duration_sec"
    | "floor_price"
    | "sold_at"
    | "amount_kg"
    | "shipping_payer"
    | "brand" // ブランドのバッジ（#62）
    | "wants_count" // 「人気」のバッジ（#52）に使う
  > &
  PortionState; // 小分けの数と、売れた分（#66）。買う小分けと「残り n / m」に使う

// 画面に取り込む lots の件数（新しい順）。需給ボードの「直近 N 件」もこの値
export const LOTS_LIMIT = 50;

export type LotStatus = "waiting" | "active" | "ended" | "sold";
export type Tab = "active" | "waiting" | "ended";

type PriceFields = Pick<
  Lot,
  "start_price" | "floor_price" | "starts_at" | "decline_sec"
>;

const startMs = (lot: Pick<Lot, "starts_at">) =>
  new Date(lot.starts_at).getTime();
const endMs = (lot: Pick<Lot, "starts_at" | "duration_sec">) =>
  startMs(lot) + lot.duration_sec * 1000;

// 開始〜decline_sec で開始価格→下限価格へ直線で下がり、以降は下限で止まる。
// 結果は常に floor_price 以上 start_price 以下の整数。
// 業者の購入で記録される値段は、DB のトリガー（supabase/migrations/0018_buy_price.sql）が同じ式で DB の now() から計算する。
// 式を変えるときは両方を直す。
// 開始前でも終了後でも値を返す。購入できるかは lotStatus(lot, now) === "active" で判定すること
export function currentPrice(lot: PriceFields, now: Date): number {
  const elapsedSec = (now.getTime() - startMs(lot)) / 1000;
  if (elapsedSec <= 0) return lot.start_price;
  if (elapsedSec >= lot.decline_sec) return lot.floor_price;
  const price =
    lot.start_price -
    ((lot.start_price - lot.floor_price) * elapsedSec) / lot.decline_sec;
  return Math.min(
    lot.start_price,
    Math.max(lot.floor_price, Math.round(price)),
  );
}

// 下限価格に着いたか（開始前は false）
export function reachedFloor(lot: PriceFields, now: Date): boolean {
  return (now.getTime() - startMs(lot)) / 1000 >= lot.decline_sec;
}

// "sold"：業者が競りで買った（lots.sold_at）か、消費者が小分けを全部買った（#66）。小分けが残っていれば終了のまま
export function lotStatus(lot: Lot, now: Date): LotStatus {
  if (lot.sold_at !== null || portionsAllSold(lot.lot_portions)) return "sold";
  const t = now.getTime();
  if (t < startMs(lot)) return "waiting";
  if (t >= endMs(lot)) return "ended";
  return "active";
}

// 競りが終わって売れ残ったロットの小分けを、消費者が買える時間（#49、#66）。
// supabase/migrations/0015_lot_portions.sql の interval '30 minutes' と同じ。変えるときは両方を直す
export const CONSUMER_WINDOW_SEC = 1800;

export type ConsumerOffer = "before" | "open" | "closed" | "sold";

// 消費者が買えるか。終了ちょうどから CONSUMER_WINDOW_SEC 後の直前までが "open"（DB の lot_portions_buy と同じ半開区間）。
// before＝まだ競り（待機中・競り中）、closed＝売れ残ったまま窓が閉じた（買える小分けが無い場合も）、
// sold＝売れた（業者が丸ごと買った、または小分けが全部売れた）。
// lot_portions を渡さない呼び出し（小分けを読んでいない画面）は、小分けを見ずに時刻と sold_at だけで決める。
// 買えるかの判定は画面の見た目だけ。最後は DB の policy が now() で決める
export function consumerOffer(
  lot: Pick<Lot, "starts_at" | "duration_sec" | "sold_at"> &
    Partial<Pick<PortionState, "lot_portions">>,
  now: Date,
): ConsumerOffer {
  if (lot.sold_at !== null) return "sold";
  const rows = lot.lot_portions;
  if (rows && portionsAllSold(rows)) return "sold";
  const t = now.getTime();
  const end = endMs(lot);
  if (t < end) return "before";
  // 小分けの行が無いロット（出品の 2 段目に失敗したものなど）は、消費者に買えない
  if (rows && rows.length === 0) return "closed";
  return t < end + CONSUMER_WINDOW_SEC * 1000 ? "open" : "closed";
}

// 消費者が買えるのが終わるまでの秒数（"open" のときの残り時間。0 未満にはしない）
export function secondsUntilOfferEnd(
  lot: Pick<Lot, "starts_at" | "duration_sec">,
  now: Date,
): number {
  return Math.max(
    0,
    Math.ceil((endMs(lot) + CONSUMER_WINDOW_SEC * 1000 - now.getTime()) / 1000),
  );
}

export function secondsUntilStart(lot: Lot, now: Date): number {
  return Math.max(0, Math.ceil((startMs(lot) - now.getTime()) / 1000));
}

export function secondsUntilEnd(lot: Lot, now: Date): number {
  return Math.max(0, Math.ceil((endMs(lot) - now.getTime()) / 1000));
}

const pad = (n: number) => String(n).padStart(2, "0");

// 125 → "02:05"、3725 → "1:02:05"
export function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

// タブごとに分け、並べる。競り中は終了が近い順、待機中は開始が近い順、終了は新しい順
export function groupLots(lots: Lot[], now: Date): Record<Tab, Lot[]> {
  const groups: Record<Tab, Lot[]> = { active: [], waiting: [], ended: [] };
  for (const lot of lots) {
    const status = lotStatus(lot, now);
    groups[status === "sold" || status === "ended" ? "ended" : status].push(
      lot,
    );
  }
  groups.active.sort((a, b) => endMs(a) - endMs(b));
  groups.waiting.sort((a, b) => startMs(a) - startMs(b));
  groups.ended.sort((a, b) => endMs(b) - endMs(a));
  return groups;
}
