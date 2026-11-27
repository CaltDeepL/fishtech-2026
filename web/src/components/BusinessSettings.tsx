import { ChevronLeft, Fish } from "lucide-react";
import { DemoNotice } from "@/components/DemoNotice";
import {
  ComingSoonNotice,
  Field,
  Group,
  SaveButtonPlaceholder,
  controlClass,
  selectClass,
} from "@/components/SettingsParts";
import { Input } from "@/components/ui/input";
import {
  METHODS,
  SELLER_BOAT_MAX_LENGTH,
  SELLER_MAX_LENGTH,
  SELLER_NOTE_MAX_LENGTH,
} from "@/lib/lot";
import { BUSINESS_PATH } from "@/lib/route";
import { DEFAULT_REGION, REGIONS } from "@/lib/shipping";
import { cn } from "cn";

// 業者版の設定画面（#64）。見た目だけ。入力は保存せず、保存ボタンは押せない。
// 出品者のプロフィールの既定値は、将来、出品フォームの最初の入力になる
export function BusinessSettings() {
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
          <ComingSoonNotice />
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
          <Group title="出品者のプロフィールの既定値">
            <p className="text-sm text-muted-foreground">
              出品のたびに入力しなくて済むよう、よく使う内容を決めておけます
            </p>
            <Field id="business-boat" label="船名">
              <Input
                id="business-boat"
                maxLength={SELLER_BOAT_MAX_LENGTH}
                placeholder="例：第三みなと丸"
                autoComplete="off"
                className={controlClass}
              />
            </Field>
            <Field id="business-method" label="締め方（既定）">
              <select
                id="business-method"
                defaultValue={METHODS[0]}
                className={selectClass}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="business-note"
              label="ひとこと"
              hint={`${SELLER_NOTE_MAX_LENGTH} 文字まで`}
            >
              <textarea
                id="business-note"
                rows={3}
                maxLength={SELLER_NOTE_MAX_LENGTH}
                placeholder="例：朝イチで揚がった魚を、その日のうちに出します"
                className={cn(selectClass, "h-auto py-2")}
              />
            </Field>
          </Group>
          <SaveButtonPlaceholder />
        </form>
      </main>
    </div>
  );
}
