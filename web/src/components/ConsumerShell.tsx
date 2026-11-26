import type { ReactNode } from "react";
import { ChevronLeft, Fish } from "lucide-react";
import { DemoNotice } from "@/components/DemoNotice";
import { CONSUMER_PATH } from "@/lib/route";

// 消費者版の枠。上に体験版のお知らせ、藍の帯（hero）、本文。
// 本文の先頭の部品は -mt-10 で帯に重ねられるよう、帯の下を空けておく
export function ConsumerShell({
  hero,
  backToList = false,
  children,
}: {
  hero?: ReactNode;
  backToList?: boolean; // 魚のページでは、一覧へ戻るリンクを出す
  children: ReactNode;
}) {
  return (
    <div className="min-h-svh bg-background">
      <DemoNotice audience="consumer" />
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-md flex-col gap-4 px-4 pt-4 pb-14">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-widest text-primary-foreground/70">
              <Fish className="size-4" aria-hidden />
              いしかわの海の幸
            </p>
            {backToList && (
              <a
                href={CONSUMER_PATH}
                className="flex items-center text-xs font-bold text-primary-foreground/85 underline-offset-2 hover:underline"
              >
                <ChevronLeft className="size-4" aria-hidden />
                魚の一覧
              </a>
            )}
          </div>
          {hero}
        </div>
      </header>
      <main className="mx-auto flex max-w-md flex-col gap-6 p-4">
        {children}
      </main>
    </div>
  );
}
