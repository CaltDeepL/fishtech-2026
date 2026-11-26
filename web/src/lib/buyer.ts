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

// localStorage が使えなくても（プライベートモードなど）動くようにする
export function loadBuyer(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveBuyer(buyer: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, buyer);
  } catch {
    // 覚えられないだけなので無視する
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

export function saveConsumerName(name: string): void {
  try {
    localStorage.setItem(CONSUMER_NAME_KEY, name);
  } catch {
    // 覚えられないだけなので無視する
  }
}

// 届け先の地域（#44）。送料の目安に使う。ログインが無いので端末に覚えるだけ
const REGION_KEY = "fishtech:region";

export function loadRegion(): Region {
  try {
    const saved = localStorage.getItem(REGION_KEY) ?? "";
    return isRegion(saved) ? saved : DEFAULT_REGION;
  } catch {
    return DEFAULT_REGION;
  }
}

export function saveRegion(region: Region): void {
  try {
    localStorage.setItem(REGION_KEY, region);
  } catch {
    // 覚えられないだけなので無視する
  }
}
