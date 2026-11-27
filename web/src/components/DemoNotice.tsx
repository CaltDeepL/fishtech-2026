import { cn } from "cn";
import { ArrowLeftRight, Info } from "lucide-react";
import { BUSINESS_PATH, CONSUMER_PATH, HOME_PATH } from "@/lib/route";

type Audience = "business" | "consumer";

// 本番で求める登録・ログイン。体験会では作らず、説明だけを出す
export const SIGN_IN_NOTE: Record<Audience, string> = {
  business: "本番では、事業者として登録し、ログインして使います",
  consumer: "本番では、会員登録し、ログインして使います",
};

const OTHER: Record<Audience, { label: string; href: string }> = {
  business: { label: "消費者版へ", href: CONSUMER_PATH },
  consumer: { label: "業者版へ", href: BUSINESS_PATH },
};

// 体験版であることと、もう一方の版への切り替え。画面のいちばん上に置く
export function DemoNotice({
  audience,
  wide = false,
}: {
  audience: Audience;
  wide?: boolean; // 一覧の画面（page-wide）と左右をそろえる
}) {
  const other = OTHER[audience];
  return (
    <aside aria-label="体験版のお知らせ" className="bg-ai-soft text-primary">
      <div
        className={cn(
          wide ? "page-wide" : "page-narrow",
          "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs",
        )}
      >
        <p className="flex min-w-0 flex-1 items-start gap-1.5">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            <strong className="font-bold">体験版</strong>：
            {SIGN_IN_NOTE[audience]}
          </span>
        </p>
        <nav
          aria-label="版の切り替え"
          className="flex shrink-0 gap-3 font-bold"
        >
          <a href={HOME_PATH} className="underline-offset-2 hover:underline">
            入口
          </a>
          <a
            href={other.href}
            className="flex items-center gap-1 underline-offset-2 hover:underline"
          >
            <ArrowLeftRight className="size-3.5" aria-hidden />
            {other.label}
          </a>
        </nav>
      </div>
    </aside>
  );
}
