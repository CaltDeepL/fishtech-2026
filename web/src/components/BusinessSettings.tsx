import type { ComponentProps } from "react";
import { ChevronLeft, Fish } from "lucide-react";
import { DemoNotice } from "@/components/DemoNotice";
import { SellerProfileForm } from "@/components/SellerProfileForm";
import { NameRegionForm } from "@/components/NameRegionForm";
import { HistoryPlaceholder } from "@/components/SettingsParts";
import { loadBuyer, saveBuyer, validateBuyer, BUYER_MAX_LENGTH } from "@/lib/buyer";
import { uploadPhoto } from "@/lib/lots";
import { supabase } from "@/lib/supabase";
import { BUSINESS_PATH } from "@/lib/route";

type Props = {
  // 顔写真を置く関数。省略すると、接続先があれば Supabase に置く（接続先が無ければ、顔写真の欄は出ない）
  onUploadPhoto?: ComponentProps<typeof SellerProfileForm>["onUploadPhoto"];
};

const client = supabase; // import した値は、コールバックの中で null の絞り込みが効かない
const defaultUpload: Props["onUploadPhoto"] = client
  ? (blob) => uploadPhoto(client, blob)
  : undefined;

// 業者版の設定画面（#64）。屋号・届け先の地域（#72）と出品者のプロフィール（#70）が実際に保存される。
// 屋号は購入と出品の両方で使う。履歴の欄は見た目だけ
export function BusinessSettings({ onUploadPhoto = defaultUpload }: Props) {
  return (
    <div className="min-h-svh bg-background">
      <DemoNotice audience="business" />
      <header className="sticky top-0 z-20 bg-primary text-primary-foreground shadow-md">
        <div className="mx-auto flex h-14 max-w-md items-center gap-2 px-4">
          <span className="grid size-8 place-items-center rounded-md bg-shu text-shu-foreground">
            <Fish className="size-5" aria-hidden />
          </span>
          <h1 className="text-lg font-bold tracking-wide">設定</h1>
          <span className="rounded-sm border border-primary-foreground/40 px-1.5 text-xs">
            業者版
          </span>
          <a
            href={BUSINESS_PATH}
            className="ml-auto flex h-10 items-center px-2 text-sm font-bold text-primary-foreground/85 underline-offset-2 hover:underline"
          >
            <ChevronLeft className="size-4" aria-hidden />
            競りに戻る
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-md p-4">
        <NameRegionForm
          ariaLabel="屋号と届け先"
          title="屋号と届け先"
          nameId="business-seller"
          regionId="business-region"
          nameLabel="屋号・店名"
          nameHint="出品と購入の名前に使います"
          namePlaceholder="例：山田水産"
          nameAutoComplete="organization"
          maxLength={BUYER_MAX_LENGTH}
          initialName={loadBuyer()}
          validate={validateBuyer}
          saveName={saveBuyer}
        />
        <div className="mt-4 flex flex-col gap-4">
          <SellerProfileForm onUploadPhoto={onUploadPhoto} />
          <HistoryPlaceholder
            title="出品履歴"
            empty="出品した魚の履歴が、ここに出ます"
          />
          <HistoryPlaceholder
            title="購入履歴"
            empty="競りで買った魚の履歴が、ここに出ます"
          />
        </div>
      </main>
    </div>
  );
}
