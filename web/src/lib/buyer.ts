import { DEFAULT_REGION, isRegion, type Region } from "./shipping";

export const BUYER_MAX_LENGTH = 30;
const STORAGE_KEY = "fishtech:buyer";

export type BuyerCheck =
  { ok: true; buyer: string } | { ok: false; error: string };

export function validateBuyer(raw: string): BuyerCheck {
  const buyer = raw.trim();
  if (buyer === "") return { ok: false, error: "屋号・店名を入力してください" };
  if (buyer.length > BUYER_MAX_LENGTH) {
    return {
      ok: false,
      error: `屋号・店名は ${BUYER_MAX_LENGTH} 文字以内で入力してください`,
    };
  }
  return { ok: true, buyer };
}

// 業者の屋号・店名（購入と出品で共通。設定画面で保存する）。
// 以前は出品用を別のキー（fishtech:seller）に覚えていたので、新しいキーが空ならそちらを引き継ぐ。
// localStorage が使えなくても（プライベートモードなど）動くようにする
const LEGACY_SELLER_KEY = "fishtech:seller";

export function loadBuyer(): string {
  try {
    return (
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_SELLER_KEY) ??
      ""
    );
  } catch {
    return "";
  }
}

// 書けたら true。設定画面は、書けなかったときに「保存できませんでした」を出すために使う
export function saveBuyer(buyer: string): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, buyer);
    return true;
  } catch {
    return false;
  }
}

// 消費者が売れ残りを買うときの名前（#49）。ニックネームでよい。業者の屋号（上）とは別に覚える
// （同じ端末を業者版と消費者版の両方で触っても、取り違えない）
const CONSUMER_NAME_KEY = "fishtech:consumer-name";

export function validateConsumerName(raw: string): BuyerCheck {
  const buyer = raw.trim();
  if (buyer === "") {
    return {
      ok: false,
      error: "名前（ニックネームでも構いません）を入力してください",
    };
  }
  if (buyer.length > BUYER_MAX_LENGTH) {
    return {
      ok: false,
      error: `名前は ${BUYER_MAX_LENGTH} 文字以内で入力してください`,
    };
  }
  return { ok: true, buyer };
}

export function loadConsumerName(): string {
  try {
    return localStorage.getItem(CONSUMER_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveConsumerName(name: string): boolean {
  try {
    localStorage.setItem(CONSUMER_NAME_KEY, name);
    return true;
  } catch {
    return false;
  }
}

// 届け先の地域（#44）。送料の目安に使う。ログインが無いので端末に覚えるだけ。業者版・消費者版の設定画面で保存する（共通の 1 つ）
const REGION_KEY = "fishtech:region";

export function loadRegion(): Region {
  try {
    const saved = localStorage.getItem(REGION_KEY) ?? "";
    return isRegion(saved) ? saved : DEFAULT_REGION;
  } catch {
    return DEFAULT_REGION;
  }
}

export function saveRegion(region: Region): boolean {
  try {
    localStorage.setItem(REGION_KEY, region);
    return true;
  } catch {
    return false;
  }
}
