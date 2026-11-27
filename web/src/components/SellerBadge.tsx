import { SellerAvatar } from "@/components/SellerAvatar";
import { sellerAvatar, sellerTexts, type SellerProfileColumns } from "@/lib/sellerProfile";

type Props = {
  seller: string; // 屋号
  profile: SellerProfileColumns;
};

// 一覧の 1 件に添える、出品者の小さな札（#51）：丸い顔写真かアイコン、屋号、船名。
// 顔写真・アイコン・船名のどれも無い出品には何も出さない（一覧は今までどおり）。
// ひとこと・漁法のこだわりは、一覧では混むので魚のページだけに出す
export function SellerBadge({ seller, profile }: Props) {
  const hasAvatar =
    sellerAvatar(profile, import.meta.env.VITE_SUPABASE_URL) !== null;
  const { boat } = sellerTexts(profile);
  if (!hasAvatar && boat === null) return null;
  return (
    <span
      data-testid="seller-badge"
      className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground"
    >
      <SellerAvatar profile={profile} seller={seller} className="size-6 text-sm" />
      <span className="truncate">
        {seller}
        {boat && `（${boat}）`}
      </span>
    </span>
  );
}
