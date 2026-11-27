import type { ComponentProps } from "react";
import { ChevronLeft, Fish } from "lucide-react";
import { DemoNotice } from "@/components/DemoNotice";
import { SellerProfileForm } from "@/components/SellerProfileForm";
import {
  ComingSoonNotice,
  Field,
  Group,
  HistoryPlaceholder,
  SaveButtonPlaceholder,
  controlClass,
  selectClass,
} from "@/components/SettingsParts";
import { Input } from "@/components/ui/input";
import { SELLER_MAX_LENGTH } from "@/lib/lot";
import { uploadPhoto } from "@/lib/lots";
import { supabase } from "@/lib/supabase";
import { BUSINESS_PATH } from "@/lib/route";
import { DEFAULT_REGION, REGIONS } from "@/lib/shipping";

type Props = {
  // 顔写真を置く関数。省略すると、接続先があれば Supabase に置く（接続先が無ければ、顔写真の欄は出ない）
  onUploadPhoto?: ComponentProps<typeof SellerProfileForm>["onUploadPhoto"];
};

const client = supabase; // import した値は、コールバックの中で null の絞り込みが効かない
const defaultUpload: Props["onUploadPhoto"] = client
  ? (blob) => uploadPhoto(client, blob)
  : undefined;

// 業者版の設定画面（#64）。出品者のプロフィール（#70）だけが実際に保存される。
// 屋号・届け先は見た目だけ（保存せず、保存ボタンは押せない）。履歴の欄も見た目だけ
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
        <form
          aria-label="業者版の設定"
          className="flex flex-col gap-4"
          onSubmit={(e) => e.preventDefault()}
        >
          <ComingSoonNotice text="出品者のプロフィール以外は、見た目だけです。入力しても保存されません" />
          <Group title="屋号と届け先">
            <Field
              id="business-seller"
              label="屋号・店名"
              hint="出品と購入の名前に使います"
            >
              <Input
                id="business-seller"
                maxLength={SELLER_MAX_LENGTH}
                placeholder="例：山田水産"
                autoComplete="off"
                className={controlClass}
              />
            </Field>
            <Field id="business-region" label="届け先の地域">
              <select
                id="business-region"
                defaultValue={DEFAULT_REGION}
                className={selectClass}
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r === "関東" ? "関東（豊洲）" : r}
                  </option>
                ))}
              </select>
            </Field>
          </Group>
          <SaveButtonPlaceholder />
        </form>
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
