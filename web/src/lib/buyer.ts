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
