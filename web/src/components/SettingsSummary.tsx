import type { ReactNode } from "react";
import { cn } from "cn";

type Props = {
  href: string; // 設定画面
  linkLabel: string;
  warn?: boolean; // 設定がまだ無い（赤で知らせる）
  children: ReactNode;
};

// 設定画面で決めた値を、画面の中で 1 行だけ見せて、設定画面へのリンクを置く。
// 屋号・名前・届け先は設定画面でだけ変える（#72）。ここでは読むだけ
export function SettingsSummary({ href, linkLabel, warn, children }: Props) {
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-3 py-2.5 text-sm",
        warn
          ? "border-destructive/30 bg-destructive/5 text-destructive"
          : "bg-card text-foreground shadow-xs",
      )}
    >
      <span className="min-w-0 break-words">{children}</span>
      <a
        href={href}
        className="ml-auto shrink-0 font-bold text-primary underline underline-offset-2"
      >
        {linkLabel}
      </a>
    </p>
  );
}
