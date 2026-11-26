const DEVICE_KEY = "fishtech:device";
const WANTED_KEY = "fishtech:wanted";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// localStorage が使えないとき（プライベートモードなど）は、画面を開いている間だけ保つ
let memoryId: string | null = null;

// 「食べたい」の重複を DB の一意制約（lot_id, device_id）で止めるための端末 ID。
// ストレージを消すと変わるので、厳密な本人確認ではない
export function getDeviceId(): string {
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (saved && UUID.test(saved)) return saved;
  } catch {
    // 読めないときは下で作る
  }
  const id = memoryId ?? crypto.randomUUID();
  memoryId = id;
  try {
    localStorage.setItem(DEVICE_KEY, id);
  } catch {
    // 覚えられないだけなので無視する
  }
  return id;
}

// この端末で「食べたい」を押した魚の id（押した順。#48 の一覧が使う）
export function loadWanted(): string[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(WANTED_KEY) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

export function hasWanted(lotId: string): boolean {
  return loadWanted().includes(lotId);
}

export function markWanted(lotId: string): void {
  const ids = loadWanted();
  if (ids.includes(lotId)) return;
  try {
    localStorage.setItem(WANTED_KEY, JSON.stringify([...ids, lotId]));
  } catch {
    // 覚えられないだけなので無視する
  }
}
