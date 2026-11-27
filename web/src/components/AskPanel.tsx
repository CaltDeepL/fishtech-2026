import { useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestAnswer, type AskAudience, type AskOutcome } from "@/lib/ask";

type Props = {
  audience: AskAudience;
  lotId?: string | null; // 消費者版：いま開いている魚。「この魚」の指す先
};

const QUESTION_MAX_LENGTH = 100; // サーバー（api/_lib/ask.ts）の検査と同じ

// ワンタップの候補（#53）。押すとそのまま質問が送られる。
// 消費者版には、値段・購入の話を入れない（答えにも使わないため）。
// 業者版は、サーバーが渡す材料（出品中の魚・値段・「食べたい」の件数）から答えられるものだけにする
const SUGGESTIONS: Record<AskAudience, string[]> = {
  buyer: [
    "いま競り中の魚は？",
    "下限価格がいちばん低いのは？",
    "「食べたい」が多い魚は？",
  ],
  consumer: ["旬は？", "おすすめの食べ方", "締め方って？"],
};

// 購入者向けの対話（#32）。答えの材料はサーバーが DB から取る。ここは質問を送って答えを出すだけ
export function AskPanel({ audience, lotId = null }: Props) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<AskOutcome | null>(null);
  const sending = useRef(false); // state の反映を待たずに二重送信を止める

  async function send(text: string) {
    const q = text.trim();
    if (q === "" || sending.current) return;
    sending.current = true;
    setBusy(true);
    setOutcome(null);
    try {
      setOutcome(await requestAnswer({ audience, question: q, lotId }));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">魚について質問する</h2>
      <form
        className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs"
        onSubmit={(e) => {
          e.preventDefault();
          void send(question);
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`ask-${audience}`}>魚について質問する</Label>
          <Input
            id={`ask-${audience}`}
            value={question}
            maxLength={QUESTION_MAX_LENGTH}
            onChange={(e) => setQuestion(e.target.value)}
            className="h-11 bg-background text-base"
            autoComplete="off"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS[audience].map((suggestion) => (
            <Button
              key={suggestion}
              type="button"
              variant="outline"
              className="h-9 rounded-full border-primary/25 px-3 text-sm text-primary"
              disabled={busy}
              onClick={() => {
                setQuestion(suggestion);
                void send(suggestion);
              }}
            >
              {suggestion}
            </Button>
          ))}
        </div>
        <Button
          type="submit"
          className="h-11 w-full text-base"
          disabled={busy || question.trim() === ""}
        >
          聞く
        </Button>
      </form>
      {/* 読み上げが効くよう、結果の領域は常に描画し、中身だけ差し替える */}
      <div role="region" aria-label="答え" aria-live="polite">
        {busy && (
          <p className="text-sm text-muted-foreground">
            調べています…（20 秒ほどかかることがあります）
          </p>
        )}
        {outcome?.ok && (
          <div
            data-source={outcome.source}
            className={
              outcome.source === "template"
                ? "rounded-xl border border-dashed p-4 text-sm text-muted-foreground"
                : "rounded-2xl border border-primary/15 bg-card p-4 text-base shadow-xs"
            }
          >
            <p className="whitespace-pre-line">{outcome.text}</p>
            {outcome.source !== "template" &&
              (outcome.sources ? (
                <div className="mt-3 flex flex-col gap-1.5 border-t pt-3">
                  <p className="text-xs text-muted-foreground">
                    出品されている魚の情報と、次の Web
                    ページをもとに答えています。Web
                    の情報は、出品されている魚そのものの情報ではありません
                  </p>
                  <ul
                    aria-label="参考にした Web ページ"
                    className="flex flex-col gap-1"
                  >
                    {outcome.sources.map(({ url, title }) => (
                      <li key={url}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-sm text-primary underline underline-offset-2"
                        >
                          <ExternalLink
                            className="size-3.5 shrink-0"
                            aria-hidden
                          />
                          <span className="truncate">{title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">
                  出品されている魚の情報だけから答えています
                </p>
              ))}
          </div>
        )}
      </div>
      {outcome && !outcome.ok && (
        <p role="alert" className="text-sm text-destructive">
          {outcome.error}
        </p>
      )}
    </section>
  );
}
