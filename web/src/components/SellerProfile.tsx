import { SellerAvatar } from "@/components/SellerAvatar";
import {
  hasSellerProfile,
  sellerTexts,
  type SellerProfileColumns,
} from "@/lib/sellerProfile";

type Props = {
  seller: string; // 屋号
  profile: SellerProfileColumns;
};

// 魚のページの、出品者のプロフィールの枠（#51）：顔写真かアイコン、屋号・船名、漁法のこだわり、ひとこと。
// 何も入っていない出品には、枠ごと出さない
export function SellerProfile({ seller, profile }: Props) {
  if (!hasSellerProfile(profile, import.meta.env.VITE_SUPABASE_URL)) return null;
  const { boat, method, note } = sellerTexts(profile);
  return (
    <section
      aria-label="出品者のプロフィール"
      className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs"
    >
      <div className="flex items-center gap-3">
        <SellerAvatar
          profile={profile}
          seller={seller}
          className="size-14 text-3xl"
        />
        <div className="flex min-w-0 flex-col">
          <h2 className="text-xs font-bold text-muted-foreground">
            獲った人・出した人
          </h2>
          <p className="text-lg font-bold break-words">{seller}</p>
          {boat && (
            <p className="text-sm text-muted-foreground break-words">
              船：{boat}
            </p>
          )}
        </div>
      </div>
      {method && (
        <div className="flex flex-col gap-0.5">
          <h3 className="text-xs font-bold text-muted-foreground">
            漁法のこだわり
          </h3>
          <p className="text-base leading-relaxed whitespace-pre-line break-words">
            {method}
          </p>
        </div>
      )}
      {note && (
        <div className="flex flex-col gap-0.5">
          <h3 className="text-xs font-bold text-muted-foreground">ひとこと</h3>
          <p className="text-base leading-relaxed whitespace-pre-line break-words">
            {note}
          </p>
        </div>
      )}
    </section>
  );
}
