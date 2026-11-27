// 出品者のプロフィール（#51）の、画面に出す側の小さな部品。
// 一覧（SellerBadge）と魚のページ（SellerProfile）で、何を出すか・出さないかを同じ基準にする
import { isPhotoUrl } from "./photo.ts";
import { findSellerIcon, type SellerIcon } from "./sellerIcon.ts";

export type SellerProfileColumns = {
  seller_boat?: string | null;
  seller_method?: string | null;
  seller_note?: string | null;
  seller_face_url?: string | null;
  seller_icon?: string | null;
};

// 顔写真（URL が自分の接続先のものだけ）かアイコン。どちらも無ければ null
export type SellerAvatar =
  | { kind: "photo"; url: string }
  | { kind: "icon"; key: SellerIcon; emoji: string; label: string };

export function sellerAvatar(
  p: SellerProfileColumns,
  supabaseUrl: string | undefined,
): SellerAvatar | null {
  if (p.seller_face_url && isPhotoUrl(p.seller_face_url, supabaseUrl)) {
    return { kind: "photo", url: p.seller_face_url };
  }
  const icon = findSellerIcon(p.seller_icon);
  return icon
    ? { kind: "icon", key: icon.key, emoji: icon.emoji, label: icon.label }
    : null;
}

// 魚のページの枠に出す文字。空・空白だけは出さない
export function sellerTexts(p: SellerProfileColumns): {
  boat: string | null;
  method: string | null;
  note: string | null;
} {
  const clean = (s: string | null | undefined) => {
    const t = s?.trim() ?? "";
    return t === "" ? null : t;
  };
  return {
    boat: clean(p.seller_boat),
    method: clean(p.seller_method),
    note: clean(p.seller_note),
  };
}

// 枠を出すか。顔写真・アイコン・3 つの文字のどれも無ければ出さない
export function hasSellerProfile(
  p: SellerProfileColumns,
  supabaseUrl: string | undefined,
): boolean {
  const t = sellerTexts(p);
  return (
    sellerAvatar(p, supabaseUrl) !== null ||
    t.boat !== null ||
    t.method !== null ||
    t.note !== null
  );
}
