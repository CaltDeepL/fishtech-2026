// 出品者のプロフィールに使うアイコン（#51）。顔写真を載せない出品者が選ぶ。
// 保存値は英字キー（lots.seller_icon の check 制約と同じ。supabase/migrations/0012_seller_profile.sql）。
// 画像ファイルは置かない。絵文字と表示名はここだけで持つ

export const SELLER_ICONS = [
  { key: "boat", emoji: "⛵", label: "船" },
  { key: "fish", emoji: "🐟", label: "魚" },
  { key: "wave", emoji: "🌊", label: "波" },
  { key: "anchor", emoji: "⚓", label: "いかり" },
  { key: "rod", emoji: "🎣", label: "釣りざお" },
  { key: "shrimp", emoji: "🦐", label: "えび" },
] as const;

export type SellerIcon = (typeof SELLER_ICONS)[number]["key"];

const KEYS: readonly string[] = SELLER_ICONS.map((i) => i.key);

export function isSellerIcon(value: unknown): value is SellerIcon {
  return typeof value === "string" && KEYS.includes(value);
}

// キーから絵文字と表示名を引く。決まったキー以外（null・古い値）は null
export function findSellerIcon(
  key: string | null | undefined,
): (typeof SELLER_ICONS)[number] | null {
  return SELLER_ICONS.find((i) => i.key === key) ?? null;
}
