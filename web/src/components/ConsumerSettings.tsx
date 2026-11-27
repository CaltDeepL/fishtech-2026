import { ConsumerShell } from "@/components/ConsumerShell";
import { NameRegionForm } from "@/components/NameRegionForm";
import {
  ComingSoonBadge,
  Group,
  HistoryPlaceholder,
} from "@/components/SettingsParts";
import {
  BUYER_MAX_LENGTH,
  loadConsumerName,
  saveConsumerName,
  validateConsumerName,
} from "@/lib/buyer";

const NOTICES = [
  "気になる魚の「食べたい」が、買える状態になったとき",
  "旬の魚が出品されたとき",
];

// 消費者版の設定画面（#64）。名前と届け先の地域は実際に保存される（#72）。通知と履歴の欄は見た目だけ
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
      <div className="-mt-10 flex flex-col gap-4">
        <NameRegionForm
          ariaLabel="名前と届け先"
          title="あなたについて"
          nameId="consumer-name"
          regionId="consumer-region"
          nameLabel="名前（ニックネーム）"
          nameHint="売れ残りを買うときの名前に使います"
          namePlaceholder="例：さかな太郎"
          nameAutoComplete="nickname"
          maxLength={BUYER_MAX_LENGTH}
          initialName={loadConsumerName()}
          validate={validateConsumerName}
          saveName={saveConsumerName}
        />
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
