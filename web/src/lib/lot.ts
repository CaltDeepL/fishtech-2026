import { isBrand, type BrandCode } from "./brand.ts";
import { isShippingPayer, type ShippingPayer } from "./shipping.ts";

export const METHODS = [
  "活け締め",
  "神経締め",
  "氷締め",
  "野締め",
  "その他",
] as const;
export const DURATIONS_MIN = [5, 10, 15, 30] as const;
export const DECLINES_MIN = [3, 5, 10, 15, 30] as const; // 下限価格まで下がり切るまで
export const SELLER_MAX_LENGTH = 30; // DB の lots_seller_len と同じ
export const DESCRIPTION_MAX_LENGTH = 300; // DB の lots_description_len と同じ
// 出品者のプロフィール（#51）。DB の lots_seller_boat_len / lots_seller_method_len / lots_seller_note_len と同じ
export const SELLER_BOAT_MAX_LENGTH = 30;
export const SELLER_METHOD_MAX_LENGTH = 100;
export const SELLER_NOTE_MAX_LENGTH = 100;
export const START_IN_MIN = [0, 5, 10, 30, 60] as const; // 出品から開始まで（0 = 今すぐ）
// 売れ残ったときの小分けの数（#66）。1〜10 の整数を出品者が決める（ADR 0007）。
// DB の lots_portions_values（0016 の check (portions between 1 and 10)）と同じ。変えるときは両方を直す
export const PORTIONS_MIN = 1;
export const PORTIONS_MAX = 10;
export function isPortions(n: number): boolean {
  return Number.isInteger(n) && n >= PORTIONS_MIN && n <= PORTIONS_MAX;
}
// 入力欄の文字を小分けの数にする。整数の数字だけ（"1.5"・"1e1"・"0x3"・空は null）で、範囲の外も null
export function parsePortions(s: string): number | null {
  const t = s.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return isPortions(n) ? n : null;
}

export type LotFormValues = {
  seller: string;
  species: string;
  amountKg: string;
  method: string;
  origin: string;
  landedAt: string; // <input type="datetime-local"> の値（YYYY-MM-DDTHH:mm、ローカル時刻）
  startPrice: string;
  floorPrice: string;
  durationMin: string;
  declineMin: string;
  startInMin: string;
  description: string; // 任意。出品者が手で入れる紹介文（空なら出さない）
  shippingPayer: string; // "seller" か "buyer"（#44）
  portions: string; // 売れ残ったときの小分けの数（#66）。1〜10 の整数の文字。既定は "1"
  brand: string; // 任意（#62）。空 = なし、それ以外は BRANDS のコード
  // 出品者のプロフィール（#51）。すべて任意（空なら送らない）。顔写真は写真の選択と別に持つ（sellerFaceUrl は前回の URL）
  sellerBoat: string;
  sellerMethod: string;
  sellerNote: string;
  sellerFaceUrl: string; // 前回の顔写真の公開 URL。空なら無し
};

export type LotFormErrors = Partial<Record<keyof LotFormValues, string>>;

// lots に insert できる列だけ（購入列 buyer / sold_* は含めない。0001_init.sql の grant と一致）
export type LotInsert = {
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
  description: string | null;
  shipping_payer: ShippingPayer;
  portions: number; // 売れ残ったときの小分けの数（#66）。出品後は変えられない
  brand: BrandCode | null; // ブランド（任意。#62）。空欄は null
  photo_url: string | null; // 写真（任意）。縮めて Storage に置いた公開 URL（#47）
  seller_boat: string | null; // プロフィール（#51）。空欄は null
  seller_method: string | null;
  seller_note: string | null;
  seller_face_url: string | null; // 顔写真（任意）。photo_url と同じ仕組みで置いた公開 URL
};

const INT_MAX = 2_147_483_647; // Postgres の integer の上限

const pad = (n: number) => String(n).padStart(2, "0");

export function toDatetimeLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 文字数は Postgres の char_length（コードポイント）に合わせる。絵文字 1 つを 1 文字と数える
export function charCount(s: string): number {
  return [...s].length;
}

export type SellerProfile = Pick<
  LotFormValues,
  | "sellerBoat"
  | "sellerMethod"
  | "sellerNote"
  | "sellerFaceUrl"
>;

export const EMPTY_PROFILE: SellerProfile = {
  sellerBoat: "",
  sellerMethod: "",
  sellerNote: "",
  sellerFaceUrl: "",
};

export type SellerProfileErrors = Partial<
  Record<"sellerBoat" | "sellerMethod" | "sellerNote", string>
>;

// 出品者のプロフィールの文字数の検査（#51）。出品フォームと設定画面（#70）で共用する
export function validateSellerProfile(
  v: Pick<SellerProfile, "sellerBoat" | "sellerMethod" | "sellerNote">,
): SellerProfileErrors {
  const errors: SellerProfileErrors = {};
  if (charCount(v.sellerBoat.trim()) > SELLER_BOAT_MAX_LENGTH) {
    errors.sellerBoat = `船名は ${SELLER_BOAT_MAX_LENGTH} 文字以内にしてください`;
  }
  if (charCount(v.sellerMethod.trim()) > SELLER_METHOD_MAX_LENGTH) {
    errors.sellerMethod = `漁法のこだわりは ${SELLER_METHOD_MAX_LENGTH} 文字以内にしてください`;
  }
  if (charCount(v.sellerNote.trim()) > SELLER_NOTE_MAX_LENGTH) {
    errors.sellerNote = `ひとことは ${SELLER_NOTE_MAX_LENGTH} 文字以内にしてください`;
  }
  return errors;
}

export function initialValues(
  now: Date,
  seller = "",
  profile: SellerProfile = EMPTY_PROFILE,
): LotFormValues {
  return {
    ...profile,
    seller,
    species: "",
    amountKg: "",
    method: METHODS[0],
    origin: "石川県",
    landedAt: toDatetimeLocal(now),
    startPrice: "",
    floorPrice: "",
    durationMin: "10",
    declineMin: "5",
    startInMin: "0",
    description: "",
    shippingPayer: "seller",
    portions: "1",
    brand: "",
  };
}

function parsePrice(s: string): number | null {
  if (!/^\d+$/.test(s.trim())) return null;
  const n = Number(s);
  return n > 0 && n <= INT_MAX ? n : null;
}

export function validateLotForm(v: LotFormValues, now: Date): LotFormErrors {
  const errors: LotFormErrors = {};

  const seller = v.seller.trim();
  if (seller === "") {
    errors.seller = "出品者（屋号）を入れてください";
  } else if (seller.length > SELLER_MAX_LENGTH) {
    errors.seller = `出品者は ${SELLER_MAX_LENGTH} 文字以内で入れてください`;
  }

  if (v.species.trim() === "") errors.species = "魚種を入れてください";

  // 価格と同じく Number() 任せにしない（"0x10" や "1e3" を通さない）
  if (!/^\d+(\.\d+)?$/.test(v.amountKg.trim()) || Number(v.amountKg) <= 0) {
    errors.amountKg = "量は 0 より大きい数で入れてください";
  }

  if (!(METHODS as readonly string[]).includes(v.method)) {
    errors.method = "締め方を選んでください";
  }

  if (v.origin.trim() === "") errors.origin = "産地を入れてください";

  const landed = new Date(v.landedAt);
  if (v.landedAt === "" || Number.isNaN(landed.getTime())) {
    errors.landedAt = "水揚げ時刻を入れてください";
  } else if (landed.getTime() > now.getTime()) {
    errors.landedAt = "未来の時刻は選べません";
  }

  const start = parsePrice(v.startPrice);
  const floor = parsePrice(v.floorPrice);
  if (start === null)
    errors.startPrice = "開始価格は 1 円以上の整数で入れてください";
  if (floor === null)
    errors.floorPrice = "下限価格は 1 円以上の整数で入れてください";
  if (start !== null && floor !== null && floor > start) {
    errors.floorPrice = "下限価格は開始価格以下にしてください";
  }

  if (!(DURATIONS_MIN as readonly number[]).includes(Number(v.durationMin))) {
    errors.durationMin = "長さを選んでください";
  }

  const decline = Number(v.declineMin);
  if (!(DECLINES_MIN as readonly number[]).includes(decline)) {
    errors.declineMin = "下がり切るまでの時間を選んでください";
  } else if (decline > Number(v.durationMin)) {
    // DB の lots_decline_within_duration と同じ
    errors.declineMin = "下がり切るまでの時間は長さ以内にしてください";
  }

  if (!(START_IN_MIN as readonly number[]).includes(Number(v.startInMin))) {
    errors.startInMin = "開始を選んでください";
  }

  if (v.description.trim().length > DESCRIPTION_MAX_LENGTH) {
    errors.description = `説明文は ${DESCRIPTION_MAX_LENGTH} 文字以内にしてください`;
  }

  Object.assign(errors, validateSellerProfile(v));

  if (!isShippingPayer(v.shippingPayer)) {
    errors.shippingPayer = "送料の負担者を選んでください";
  }

  if (parsePortions(v.portions) === null) {
    errors.portions = `分ける数は、${PORTIONS_MIN}〜${PORTIONS_MAX} の整数で入れてください`;
  }

  if (v.brand !== "" && !isBrand(v.brand)) {
    errors.brand = "ブランドは、一覧から選んでください";
  }

  return errors;
}

// validateLotForm が通った入力だけを渡す。starts_at は出品した瞬間（now）から startInMin 分後
// photoUrl・faceUrl は、写真を選んで Storage に置けたとき（または前回の顔写真を使うとき）だけ渡す。
export function toLotInsert(
  v: LotFormValues,
  now: Date,
  photoUrl: string | null = null,
  faceUrl: string | null = null,
): LotInsert {
  const orNull = (s: string) => (s.trim() === "" ? null : s.trim());
  return {
    seller: v.seller.trim(),
    species: v.species.trim(),
    amount_kg: Number(v.amountKg),
    method: v.method,
    origin: v.origin.trim(),
    landed_at: new Date(v.landedAt).toISOString(),
    start_price: Number(v.startPrice),
    floor_price: Number(v.floorPrice),
    starts_at: new Date(
      now.getTime() + Number(v.startInMin) * 60_000,
    ).toISOString(),
    duration_sec: Number(v.durationMin) * 60,
    decline_sec: Number(v.declineMin) * 60,
    description: v.description.trim() === "" ? null : v.description.trim(),
    shipping_payer: v.shippingPayer === "buyer" ? "buyer" : "seller",
    portions: parsePortions(v.portions) ?? 1,
    brand: isBrand(v.brand) ? v.brand : null,
    photo_url: photoUrl,
    seller_boat: orNull(v.sellerBoat),
    seller_method: orNull(v.sellerMethod),
    seller_note: orNull(v.sellerNote),
    seller_face_url: faceUrl,
  };
}
