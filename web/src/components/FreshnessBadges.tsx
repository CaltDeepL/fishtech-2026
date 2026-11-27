import { cn } from "cn";
import type { Badge, BadgeKind } from "@/lib/badges";

type Props = {
  badges: Badge[];
  detail?: boolean; // true：魚のページ。しきい値と根拠の文も出す。false：一覧。バッジだけ
};

const STYLE: Record<BadgeKind, string> = {
  season: "bg-primary/10 text-primary",
  popular: "bg-shu/10 text-shu",
  rare: "bg-muted text-foreground",
  brand: "bg-accent text-accent-foreground",
};

// 魚のバッジ（旬・人気・めずらしい。#52）。魚のページでは、バッジごとにしきい値と根拠を添える
export function FreshnessBadges({ badges, detail = false }: Props) {
  if (badges.length === 0) return null;
  return (
    <div
      data-testid="fish-badges"
      className={cn("flex flex-col gap-2", !detail && "gap-0")}
    >
      <ul className="flex flex-wrap gap-1.5">
        {badges.map((b) => (
          <li
            key={b.kind}
            className={cn(
              "rounded-lg px-2 py-0.5 text-xs font-bold",
              STYLE[b.kind],
            )}
          >
            {b.label}
          </li>
        ))}
      </ul>
      {detail && (
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {badges.map((b) => (
            <li key={b.kind}>
              <span className="font-bold">{b.label}</span>：{b.reason}
              {b.source && (
                <>
                  （出典：
                  <a
                    href={b.source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {b.source.label}
                  </a>
                  ）
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
