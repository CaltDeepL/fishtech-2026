export type AskAudience = "buyer" | "consumer";
export type AskInput = {
  audience: AskAudience;
  question: string;
  lotId?: string | null; // 消費者版：いま開いている魚（QR の ?lot=）
};

// template は、LLM が使えないとき（や魚が 0 件のとき）にサーバーが返す定型の文
export type AskSource = "claude" | "gemini" | "groq" | "template";
export type AskOutcome =
  | { ok: true; text: string; source: AskSource }
  | { ok: false; error: string };

type Deps = {
  fetchFn?: typeof fetch; // テストで差し替えるため
  timeoutMs?: number;
};

// サーバー（api/_lib/providers.ts の PROVIDERS）が返しうる source と同じにする。api/_lib/ask.test.ts が食い違いを検べる
const SOURCES: readonly AskSource[] = ["claude", "gemini", "groq", "template"];
// サーバーは主・予備で最大 16 秒待つ。それより少し長く待つ
const TIMEOUT_MS = 20_000;

const RETRY = "もう一度試してください";

// 購入者向けの対話。材料は Vercel Functions（/api/ask）が DB から取る。ここでは質問だけを送る
export async function requestAnswer(
  input: AskInput,
  { fetchFn = fetch, timeoutMs = TIMEOUT_MS }: Deps = {},
): Promise<AskOutcome> {
  try {
    const res = await fetchFn("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audience: input.audience,
        question: input.question,
        ...(input.lotId ? { lotId: input.lotId } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      console.error("質問への答えの取得に失敗", res.status);
      return { ok: false, error: `答えを取得できませんでした。${RETRY}` };
    }
    const data: unknown = await res.json();
    if (
      typeof data === "object" &&
      data !== null &&
      "text" in data &&
      typeof data.text === "string" &&
      data.text.trim() !== "" &&
      "source" in data &&
      SOURCES.includes(data.source as AskSource)
    ) {
      return { ok: true, text: data.text, source: data.source as AskSource };
    }
    console.error("質問への答えの形が違う", data);
    return { ok: false, error: `答えを取得できませんでした。${RETRY}` };
  } catch (e) {
    console.error("質問への答えの取得で通信に失敗", e);
    // jsdom などでは DOMException が別物になるので、name で見分ける
    if (typeof e === "object" && e !== null && "name" in e && e.name === "TimeoutError") {
      return { ok: false, error: `時間がかかっています。${RETRY}` };
    }
    return {
      ok: false,
      error: `通信に失敗しました。電波の良い所で${RETRY}`,
    };
  }
}
