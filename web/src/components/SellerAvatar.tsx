import { cn } from "cn";
import { LotPhoto } from "@/components/LotPhoto";
import {
  sellerAvatar,
  type SellerProfileColumns,
} from "@/lib/sellerProfile";

type Props = {
  profile: SellerProfileColumns;
  seller: string; // 屋号。顔写真の alt に使う
  className?: string; // 大きさ（丸の直径）
};

// 出品者の顔写真かアイコン（#51）。丸く切って出す。どちらも無い・読めないときは何も出さない。
// 顔写真は LotPhoto を通すので、自分の Storage の公開バケットの URL だけ読み込む
export function SellerAvatar({ profile, seller, className }: Props) {
  const avatar = sellerAvatar(profile, import.meta.env.VITE_SUPABASE_URL);
  if (!avatar) return null;
  const size = cn("size-10 shrink-0 rounded-full", className);
  if (avatar.kind === "photo") {
    return (
      <LotPhoto url={avatar.url} alt={`${seller}の顔写真`} className={size} />
    );
  }
  return (
    <span
      role="img"
      aria-label={`アイコン：${avatar.label}`}
      className={cn(
        size,
        "flex items-center justify-center bg-secondary text-xl leading-none",
      )}
    >
      {avatar.emoji}
    </span>
  );
}
