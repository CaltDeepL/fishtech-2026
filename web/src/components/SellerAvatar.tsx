import { cn } from "cn";
import { LotPhoto } from "@/components/LotPhoto";
import {
  sellerFace,
  type SellerProfileColumns,
} from "@/lib/sellerProfile";

type Props = {
  profile: SellerProfileColumns;
  seller: string; // 屋号。顔写真の alt に使う
  className?: string; // 大きさ（丸の直径）
};

// 出品者の顔写真（#51）。丸く切って出す。無い・読めないときは何も出さない。
// LotPhoto を通すので、自分の Storage の公開バケットの URL だけ読み込む
export function SellerAvatar({ profile, seller, className }: Props) {
  const url = sellerFace(profile, import.meta.env.VITE_SUPABASE_URL);
  if (!url) return null;
  return (
    <LotPhoto
      url={url}
      alt={`${seller}の顔写真`}
      className={cn("size-10 shrink-0 rounded-full", className)}
    />
  );
}
