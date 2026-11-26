import Anthropic from "@anthropic-ai/sdk";

// 呼ぶ順の既定。claude（有料。確実に返すための主）→ groq → gemini（無料枠の予備。Gemini は 4〜6 秒かかり、8 秒の上限に近いので最後）
export const PROVIDERS = ["claude", "groq", "gemini"] as const;
export type Provider = (typeof PROVIDERS)[number];

export type Env = Record<string, string | undefined>;
// timeoutMs は 1 回の呼び出しの待ち時間（既定 5 秒）。事前生成のように急がない用途で伸ばす
export type Deps = { fetchFn: typeof fetch; env: Env; timeoutMs?: number };

// 既定のモデル（公式ドキュメントで 2026-11-19 に確認）。環境変数で替えられる。
// GEMINI_MODEL を thinkingLevel "minimal" に対応しないモデル（例：gemini-3.8-flash）にすると
// 400 になり、groq に切り替わる（ログに残る）
// Haiku 5.5：安く速い（1 回 約 0.2 円）。質が足りなければ CLAUDE_MODEL=claude-sonnet-5-5 に替える（ADR 0002）
const DEFAULT_CLAUDE_MODEL = "claude-haiku-5-5";
const DEFAULT_GEMINI_MODEL = "gemini-3.6-flash";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";

// 出品者を待たせすぎない。主・予備それぞれ、この時間で諦めて次へ進む
const TIMEOUT_MS = 5000;
// 説明文は 150 字ほど。思考に使われる分の余裕を見て多めに取る（費用の上限にもなる）
const MAX_OUTPUT_TOKENS = 1024;

// webSearch は Claude だけが使う（ADR 0003）。Gemini・Groq は無視して、材料だけで答える
export type Prompt = { system: string; user: string; webSearch?: boolean };

// 答えの出典（Web 検索の引用）。url は http(s) だけ
export type WebSource = { url: string; title: string };

// uncited は出典の付かない文（材料から答えた部分。数字の検査にかける）、
// cited は Web 検索の引用が付いた文（Web から得た部分）。text は両方を元の順につないだもの
export type Reply = {
  text: string;
  uncited: string;
  cited: string;
  sources: WebSource[];
};

const plain = (text: string): Reply => ({ text, uncited: text, cited: "", sources: [] });

// 1 回の質問で Web を検索する回数の上限。1 回 約 1.5 円（$10 / 1,000 回）。費用と待ち時間の歯止め
export const WEB_MAX_USES = 2;
const SOURCES_MAX = 3;

// Haiku 5.5 は基本の web_search（動的フィルタなし）を使う。石川の情報が出やすいよう、場所を伝える
const WEB_SEARCH_TOOL: Anthropic.WebSearchTool20250305 = {
  type: "web_search_20250305",
  name: "web_search",
  max_uses: WEB_MAX_USES,
  user_location: {
    type: "approximate",
    region: "Ishikawa",
    country: "JP",
    timezone: "Asia/Tokyo",
  },
};

const isHttpUrl = (u: string) => {
  try {
    const { protocol } = new URL(u);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
};

// 応答の content から、最後の検索結果より後の text ブロックだけを答えにする（「調べます」などの前置きを除く）
export function replyFromClaude(content: Anthropic.ContentBlock[]): Reply {
  const lastResult = content.findLastIndex((b) => b.type === "web_search_tool_result");
  const texts = content
    .slice(lastResult + 1)
    .flatMap((b) => (b.type === "text" ? [b] : []));
  const sources = new Map<string, WebSource>();
  let uncited = "";
  let cited = "";
  for (const b of texts) {
    const webCitations = (b.citations ?? []).flatMap((c) =>
      c.type === "web_search_result_location" ? [c] : [],
    );
    if (webCitations.length === 0) {
      uncited += b.text;
      continue;
    }
    cited += b.text;
    for (const c of webCitations) {
      if (isHttpUrl(c.url) && !sources.has(c.url) && sources.size < SOURCES_MAX) {
        sources.set(c.url, { url: c.url, title: (c.title ?? "").trim() || new URL(c.url).hostname });
      }
    }
  }
  return {
    text: texts.map((b) => b.text).join(""),
    uncited,
    cited,
    sources: [...sources.values()],
  };
}

// キーが無いときは null。HTTP エラー・通信失敗・タイムアウト・応答に本文が無いときは、理由を message に入れて投げる
export async function callProvider(
  provider: Provider,
  prompt: Prompt,
  { fetchFn, env, timeoutMs = TIMEOUT_MS }: Deps,
): Promise<Reply | null> {
  switch (provider) {
    case "claude":
      return callClaude(prompt, fetchFn, env, timeoutMs);
    case "gemini": {
      const text = await callGemini(prompt, fetchFn, env, timeoutMs);
      return text === null ? null : plain(text);
    }
    case "groq": {
      const text = await callGroq(prompt, fetchFn, env, timeoutMs);
      return text === null ? null : plain(text);
    }
  }
}

// 公式 SDK で呼ぶ。自動の再試行は切る（失敗したら、すぐ次のプロバイダに進むため）。
// Haiku 5.5 は思考が既定で入るので effort を low にし、思考の分も見て max_tokens を取る。
// temperature などは送らない（既定値以外は 400）
async function callClaude(
  prompt: Prompt,
  fetchFn: typeof fetch,
  env: Env,
  timeoutMs: number,
) {
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  const client = new Anthropic({
    apiKey,
    // 環境変数 ANTHROPIC_BASE_URL があっても、キーの送り先を変えない
    baseURL: "https://api.anthropic.com",
    fetch: fetchFn,
    maxRetries: 0,
    timeout: timeoutMs,
  });
  let message;
  try {
    message = await client.messages.create({
      model: env.CLAUDE_MODEL || DEFAULT_CLAUDE_MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      output_config: { effort: "low" },
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
      ...(prompt.webSearch && { tools: [WEB_SEARCH_TOOL] }),
    });
  } catch (e) {
    // SDK のエラーは、状態コードだけを残す（キーや本文を含めない）
    const status = e instanceof Anthropic.APIError ? e.status : undefined;
    throw new Error(
      status ? `claude HTTP ${status}` : `claude の呼び出しに失敗（${e instanceof Error ? e.name : "unknown"}）`,
    );
  }
  if (message.stop_reason === "refusal") {
    throw new Error(`claude が答えを断った（${message.stop_details?.category ?? "分類なし"}）`);
  }
  // 検索が長引いて途中で止まった。続きは頼まず、次のプロバイダに進む（待ち時間を延ばさない）
  if (message.stop_reason === "pause_turn") {
    throw new Error("claude の Web 検索が途中で止まった（pause_turn）");
  }
  // 思考のブロック（thinking）と検索の前置きは除き、本文のブロックをつなぐ
  const reply = replyFromClaude(message.content);
  if (reply.text.trim() === "") {
    throw new Error(`claude の応答に本文がない（stop_reason=${message.stop_reason ?? "なし"}）`);
  }
  return reply;
}

async function callGemini(
  prompt: Prompt,
  fetchFn: typeof fetch,
  env: Env,
  timeoutMs: number,
) {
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
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!res.ok) throw new Error(`gemini HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: {
      finishReason?: string;
      content?: { parts?: { text?: unknown; thought?: unknown }[] };
    }[];
    promptFeedback?: { blockReason?: string };
  };
  const candidate = data.candidates?.[0];
  // 思考の part（thought: true）は除き、本文の part をつなぐ
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => typeof p.text === "string" && p.thought !== true)
    .map((p) => p.text as string)
    .join("");
  if (text === "") {
    throw new Error(
      `gemini の応答に本文がない（finishReason=${candidate?.finishReason ?? "なし"}, blockReason=${data.promptFeedback?.blockReason ?? "なし"}）`,
    );
  }
  return text;
}

async function callGroq(
  prompt: Prompt,
  fetchFn: typeof fetch,
  env: Env,
  timeoutMs: number,
) {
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
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`groq HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: { finish_reason?: string; message?: { content?: unknown } }[];
  };
  const choice = data.choices?.[0];
  const text = choice?.message?.content;
  if (typeof text !== "string" || text.trim() === "") {
    throw new Error(
      `groq の応答に本文がない（finish_reason=${choice?.finish_reason ?? "なし"}）`,
    );
  }
  return text;
}
