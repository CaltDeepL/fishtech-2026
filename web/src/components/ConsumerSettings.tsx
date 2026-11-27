import { ConsumerShell } from "@/components/ConsumerShell";
import {
  ComingSoonBadge,
  ComingSoonNotice,
  Field,
  Group,
  HistoryPlaceholder,
  SaveButtonPlaceholder,
  selectClass,
} from "@/components/SettingsParts";
import { Input } from "@/components/ui/input";
import { BUYER_MAX_LENGTH } from "@/lib/buyer";
import { DEFAULT_REGION, REGIONS } from "@/lib/shipping";

const NOTICES = [
  "気になる魚の「食べたい」が、買える状態になったとき",
  "旬の魚が出品されたとき",
];

// 消費者版の設定画面（#64）。見た目だけ。入力は保存せず、保存ボタンは押せない
export function ConsumerSettings() {
  return (
    <ConsumerShell
      showSettings={false}
      backToList
      hero={
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-wide">設定</h1>
          <p className="text-sm text-primary-foreground/80">
            名前と届け先を決めておけます
          </p>
        </div>
      }
    >
      <form
        aria-label="消費者版の設定"
        className="-mt-10 flex flex-col gap-4"
        onSubmit={(e) => e.preventDefault()}
      >
        <ComingSoonNotice />
        <Group title="あなたについて">
          <Field
            id="consumer-name"
            label="名前（ニックネーム）"
            hint="「食べたい」を押したときの名前に使います"
          >
            <Input
              id="consumer-name"
              maxLength={BUYER_MAX_LENGTH}
              placeholder="例：さかな太郎"
              autoComplete="off"
              className="h-11 bg-background text-base"
            />
          </Field>
          <Field id="consumer-region" label="届け先の地域">
            <select
              id="consumer-region"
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
        <Group title="通知">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ComingSoonBadge />
            通知はまだ届きません
          </p>
          {NOTICES.map((text, i) => (
            <label key={text} className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                defaultChecked={i === 0}
                className="mt-0.5 size-5 shrink-0 accent-primary"
              />
              {text}
            </label>
          ))}
        </Group>
        <SaveButtonPlaceholder />
      </form>
      <div className="flex flex-col gap-4">
        <HistoryPlaceholder
          title="「食べたい」を押した魚"
          empty="「食べたい」を押した魚が、ここに出ます"
        />
        <HistoryPlaceholder
          title="購入履歴"
          empty="買った魚の履歴が、ここに出ます"
        />
      </div>
    </ConsumerShell>
  );
}
