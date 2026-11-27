import type { ReactNode } from "react";
import { cn } from "cn";
import { ChevronLeft, Settings } from "lucide-react";
import { Logo } from "@/components/Logo";
import { DemoNotice } from "@/components/DemoNotice";
import { CONSUMER_PATH, CONSUMER_SETTINGS_PATH } from "@/lib/route";

// 消費者版の枠。上に体験版のお知らせ、ロゴの紺の帯（hero）、本文。
// 本文の先頭の部品は -mt-10 で帯に重ねられるよう、帯の下を空けておく
export function ConsumerShell({
  hero,
  backToList = false,
  showSettings = true,
  wide = false,
  children,
}: {
  hero?: ReactNode;
  backToList?: boolean; // 魚のページでは、一覧へ戻るリンクを出す
  showSettings?: boolean; // 設定画面への入口（#64）。設定画面自身では出さない
  wide?: boolean; // 一覧の画面は、タブレット・PC で幅を広げる（#63）
  children: ReactNode;
}) {
  return (
    <div className="min-h-svh bg-background">
      <DemoNotice audience="consumer" wide={wide} />
      <header className="bg-primary text-primary-foreground">
        <div
          className={cn(
            wide ? "page-wide" : "page-narrow",
            "flex flex-col gap-4 px-4 pt-4 pb-14",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-widest text-primary-foreground/70">
              <Logo className="size-6 text-primary-foreground" />
              いしかわの海の幸
            </p>
            <div className="flex items-center gap-3">
              {backToList && (
                <a
                  href={CONSUMER_PATH}
                  className="flex items-center text-xs font-bold text-primary-foreground/85 underline-offset-2 hover:underline"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                  魚の一覧
                </a>
              )}
              {showSettings && (
                <a
                  href={CONSUMER_SETTINGS_PATH}
                  className="flex items-center gap-1 text-xs font-bold text-primary-foreground/85 underline-offset-2 hover:underline"
                >
                  <Settings className="size-3.5" aria-hidden />
                  設定
                </a>
              )}
            </div>
          </div>
          {hero}
        </div>
      </header>
      <main
        className={cn(
          wide ? "page-wide" : "page-narrow",
          "flex flex-col gap-6 p-4",
        )}
      >
        {children}
      </main>
    </div>
  );
}
