import type { ReactNode } from "react";
import { cn } from "cn";
import { Label } from "@/components/ui/label";

// 設定画面（#64）の部品。見た目は LotForm の Group / Field に揃えてある。
// LotForm は触らないので、ここに写している。保存をつなぐタスクで共通化を検討する

// iOS は 16px 未満の入力欄に触れると拡大するので text-base にする
export const controlClass = "h-11 bg-background text-base";
export const selectClass = cn(
  "w-full rounded-lg border border-input bg-transparent px-2.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
  controlClass,
);

// まだ動かない機能の印
export function ComingSoonBadge() {
  return (
    <span className="rounded-lg bg-muted px-2 py-0.5 text-xs font-bold text-foreground">
      準備中
    </span>
  );
}

// 画面の先頭に出す、「見た目だけ」の説明
export function ComingSoonNotice({
  text = "この画面は見た目だけです。入力しても保存されません",
}: {
  text?: string;
}) {
  return (
    <p className="flex items-center gap-2 rounded-2xl border border-dashed bg-card p-3 text-sm text-muted-foreground">
      <ComingSoonBadge />
      <span>{text}</span>
    </p>
  );
}

export function Group({
  title,
  disabled,
  children,
}: {
  title: string;
  disabled?: boolean; // 中の入力欄をまとめて無効にする（保存中に書き換えさせない）
  children: ReactNode;
}) {
  return (
    <fieldset
      disabled={disabled}
      className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs">
      <legend className="float-left mb-1 flex w-full items-center gap-2 text-sm font-bold text-primary">
        <span aria-hidden className="h-4 w-1 rounded-full bg-shu" />
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

// 保存ボタン。押せない（保存の処理は入れていない）
export function SaveButtonPlaceholder() {
  return (
    <button
      type="button"
      disabled
      className="h-12 w-full rounded-lg bg-primary text-base font-bold text-primary-foreground opacity-50"
    >
      保存（準備中）
    </button>
  );
}

// 履歴の欄（見た目だけ）。中身はまだ取らない
export function HistoryPlaceholder({
  title,
  empty,
}: {
  title: string;
  empty: string;
}) {
  return (
    <Group title={title}>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <ComingSoonBadge />
        {empty}
      </p>
    </Group>
  );
}
