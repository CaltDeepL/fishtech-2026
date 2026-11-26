import { ChevronRight, Fish, Gavel, Heart, LogIn } from "lucide-react";
import { SIGN_IN_NOTE } from "@/components/DemoNotice";
import { BUSINESS_PATH, CONSUMER_PATH } from "@/lib/route";

const VERSIONS = [
  {
    href: BUSINESS_PATH,
    icon: Gavel,
    name: "業者版",
    who: "産地仲買・豊洲の仲卸・飲食店",
    can: [
      "少量・珍しい魚を、出荷前に出品する",
      "時間とともに下がる値段で、先着 1 人が買う",
    ],
    signIn: SIGN_IN_NOTE.business,
    tone: "bg-primary text-primary-foreground",
  },
  {
    href: CONSUMER_PATH,
    icon: Heart,
    name: "消費者版",
    who: "魚を食べる人",
    can: [
      "産地・締め方・水揚げ時刻など、魚の情報を見る",
      "「食べたい」を押して、業者に声を届ける",
    ],
    signIn: SIGN_IN_NOTE.consumer,
    tone: "bg-shu text-shu-foreground",
  },
] as const;

// 体験会の入口。業者版と消費者版のどちらも、ここから触れる
export function Home() {
  return (
    <div className="min-h-svh bg-background">
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-md flex-col gap-3 px-4 pt-8 pb-16">
          <span className="grid size-11 place-items-center rounded-lg bg-shu text-shu-foreground">
            <Fish className="size-7" aria-hidden />
          </span>
          <h1 className="text-3xl font-bold tracking-wide">
            FishTech 競り下げ
          </h1>
          <p className="text-base leading-relaxed text-primary-foreground/85">
            石川の少量・珍しい魚を、出荷前に買い手へつなぐ
          </p>
        </div>
      </header>
      <main className="mx-auto -mt-10 flex max-w-md flex-col gap-4 px-4 pb-10">
        <h2 className="sr-only">版を選ぶ</h2>
        {VERSIONS.map(({ href, icon: Icon, name, who, can, signIn, tone }) => (
          <a
            key={name}
            href={href}
            className="group flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <div className="flex items-center gap-3">
              <span
                className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}
              >
                <Icon className="size-6" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-xl font-bold">{name}</span>
                <span className="text-sm text-muted-foreground">{who}</span>
              </div>
              <ChevronRight
                className="size-6 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </div>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {can.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <p className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              <LogIn className="size-3.5 shrink-0" aria-hidden />
              {signIn}
            </p>
          </a>
        ))}
        <p className="text-center text-sm text-muted-foreground">
          体験会では、登録・ログインなしで両方を触れます
        </p>
      </main>
    </div>
  );
}
