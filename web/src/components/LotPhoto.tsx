import { useState } from "react";
import { cn } from "cn";
import { isPhotoUrl } from "@/lib/photo";

type Props = {
  url: string | null;
  alt: string; // 魚種
  className?: string; // 大きさ・形・角。省略すると、幅いっぱいの 4:3
};

// 出品の写真（#47）。自分の Storage の公開バケットの URL だけ出す（DB の検査をすり抜けた行・
// 別プロジェクトの接続先でも、外部の画像を読み込まない）。無い・読めないときは何も出さない。
// 高さは 4:3 に固定して、読み込み中に下の内容が動かないようにする
export function LotPhoto({ url, alt, className }: Props) {
  const [failed, setFailed] = useState(false);
  if (failed || !isPhotoUrl(url, import.meta.env.VITE_SUPABASE_URL)) {
    return null;
  }
  return (
    <img
      src={url ?? undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn(
        "bg-muted object-cover",
        className ?? "aspect-[4/3] w-full",
      )}
    />
  );
}
