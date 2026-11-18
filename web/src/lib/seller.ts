const STORAGE_KEY = "fishtech:seller";

// 出品のたびに屋号を打ち直さなくて済むよう、前回の値を覚える（buyer.ts と同じ作り）
export function loadSeller(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveSeller(seller: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, seller);
  } catch {
    // 覚えられないだけなので無視する
  }
}
