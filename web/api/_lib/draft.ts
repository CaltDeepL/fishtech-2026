import { DRAFT_FIELD_MAX_LENGTH, METHODS } from "../../src/lib/lot.ts";
import { callProvider, PROVIDERS, type Deps, type Provider } from "./providers.ts";

export type DraftInput = { species: string; method: string; origin: string };
export type DraftSource = Provider | "template";
export type DraftResult = { text: string; source: DraftSource };

// lots.description の上限（src/lib/lot.ts の DESCRIPTION_MAX_LENGTH）に収める
const DRAFT_MAX_LENGTH = 300;
// oxlint-disable-next-line no-control-regex -- 制御文字を弾くのが目的
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

// 公開の API なので、LLM に渡す前に形と長さを確かめる。改行などの制御文字は指示の混入に使えるので弾く
export function parseDraftInput(body: unknown): DraftInput | null {
  if (typeof body !== "object" || body === null) return null;
  const { species, method, origin } = body as Record<string, unknown>;
  if (typeof species !== "string" || typeof origin !== "string") return null;
  if (typeof method !== "string" || !(METHODS as readonly string[]).includes(method)) {
    return null;
  }
  const s = species.trim();
  const o = origin.trim();
  for (const v of [s, o]) {
    if (v === "" || v.length > DRAFT_FIELD_MAX_LENGTH || CONTROL_CHARS.test(v)) return null;
  }
  return { species: s, method, origin: o };
}

export function buildPrompt({ species, method, origin }: DraftInput) {
  return {
    system:
      "あなたは魚の競り（業者向け）の出品者を手伝う書き手です。" +
      "与えられた魚種・締め方・産地から、出品の説明文を日本語で 100〜150 字で書きます。" +
      "入力にない事実（天然・養殖、水揚げの時刻、味や脂の断定、数量、価格など）は書かないでください。" +
      "見出し・箇条書き・絵文字・かぎ括弧は使わず、本文だけを返してください。",
    user: `魚種：${species}\n締め方：${method}\n産地：${origin}`,
  };
}

// どのプロバイダも使えないときの文。入力の項目だけから作る
export function templateDraft({ species, method, origin }: DraftInput): string {
  const how = method === "その他" ? "" : `${method}で処理しています。`;
  return `${origin}産の${species}です。${how}状態は現物でご確認ください。`;
}

function clean(text: string): string | null {
  const t = text.trim();
  return t === "" || t.length > DRAFT_MAX_LENGTH ? null : t;
}

// provider を先に試し、失敗（キー無し・HTTP エラー・タイムアウト・空や長すぎる応答）なら
// もう一方、それも失敗なら定型文。呼び出し側には常に文が返る
export async function generateDraft(
  provider: Provider,
  input: DraftInput,
  deps: Deps,
): Promise<DraftResult> {
  const order = [provider, ...PROVIDERS.filter((p) => p !== provider)];
  const prompt = buildPrompt(input);
  for (const p of order) {
    try {
      const text = await callProvider(p, prompt, deps);
      if (text === null) {
        console.error(`${p} はキーが未設定のため呼ばない`);
        continue;
      }
      const cleaned = clean(text);
      if (cleaned) return { text: cleaned, source: p };
      console.error(`${p} の応答が使えない（空か ${DRAFT_MAX_LENGTH} 文字超。${text.trim().length} 文字）`);
    } catch (e) {
      // message は providers.ts が組み立てた「gemini HTTP 400」「応答に本文がない」などか、fetch の失敗理由。キーは含まない
      console.error(`${p} の呼び出しに失敗`, e instanceof Error ? e.message : "unknown");
    }
  }
  return { text: templateDraft(input), source: "template" };
}
