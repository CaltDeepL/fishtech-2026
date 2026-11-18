export const PROVIDERS = ["gemini", "groq"] as const;
export type Provider = (typeof PROVIDERS)[number];

export type Env = Record<string, string | undefined>;
export type Deps = { fetchFn: typeof fetch; env: Env };

// 既定のモデル（公式ドキュメントで 2026-11-19 に確認）。環境変数で替えられる。
// GEMINI_MODEL を thinkingLevel "minimal" に対応しないモデル（例：gemini-3.8-flash）にすると
// 400 になり、groq に切り替わる（ログに残る）
const DEFAULT_GEMINI_MODEL = "gemini-3.6-flash";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";

// 出品者を待たせすぎない。主・予備それぞれ、この時間で諦めて次へ進む
const TIMEOUT_MS = 5000;
// 説明文は 150 字ほど。思考に使われる分の余裕を見て多めに取る（費用の上限にもなる）
const MAX_OUTPUT_TOKENS = 1024;

type Prompt = { system: string; user: string };

// キーが無いとき、または応答から本文を取れないときは null。HTTP エラー・通信失敗・タイムアウトは投げる
export async function callProvider(
  provider: Provider,
  prompt: Prompt,
  { fetchFn, env }: Deps,
): Promise<string | null> {
  return provider === "gemini"
    ? callGemini(prompt, fetchFn, env)
    : callGroq(prompt, fetchFn, env);
}

async function callGemini(prompt: Prompt, fetchFn: typeof fetch, env: Env) {
  const key = env.GEMINI_API_KEY;
  if (!key) return null;
  const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const res = await fetchFn(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      // キーは URL に載せない（ログやエラーに残りやすいため）
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ parts: [{ text: prompt.user }] }],
        // temperature は 3.6 以降で無視されるので送らない
        generationConfig: {
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          thinkingConfig: { thinkingLevel: "minimal" },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (!res.ok) throw new Error(`gemini HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: unknown }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === "string" ? text : null;
}

async function callGroq(prompt: Prompt, fetchFn: typeof fetch, env: Env) {
  const key = env.GROQ_API_KEY;
  if (!key) return null;
  const model = env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
  const res = await fetchFn("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      max_completion_tokens: MAX_OUTPUT_TOKENS,
      // 思考をする gpt-oss だけに送る（ほかのモデルは未知の項目で 400 になりうる）
      ...(model.startsWith("openai/gpt-oss") && {
        reasoning_effort: "low",
        include_reasoning: false,
      }),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`groq HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const text = data.choices?.[0]?.message?.content;
  return typeof text === "string" ? text : null;
}
