import presetDrafts from "@/data/description-drafts.json";
import { draftKey } from "./draftKey";

export type DraftInput = { species: string; method: string; origin: string };

export type DraftSource = "preset" | "gemini" | "groq" | "template";
export type DraftResult = { text: string; source: DraftSource } | { error: string };

type Deps = {
  fetchFn?: typeof fetch; // テストで差し替えるため
  presets?: Record<string, string>;
};

const SOURCES: readonly DraftSource[] = ["gemini", "groq", "template"];

// 説明文の下書き。よく出る組み合わせは同梱の下書きを返し（待ち時間と費用なし）、
// 外れたときだけ Vercel Functions（/api/draft）に作らせる
export async function requestDraft(
  input: DraftInput,
  { fetchFn = fetch, presets = presetDrafts }: Deps = {},
): Promise<DraftResult> {
  const hit = presets[draftKey(input.species, input.method, input.origin)];
  if (hit) return { text: hit, source: "preset" };

  try {
    const res = await fetchFn("/api/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      console.error("下書きの取得に失敗", res.status);
      return { error: "下書きを作れませんでした。説明文は自分で入れてください" };
    }
    const data: unknown = await res.json();
    if (
      typeof data === "object" &&
      data !== null &&
      "text" in data &&
      typeof data.text === "string" &&
      data.text.trim() !== "" &&
      "source" in data &&
      SOURCES.includes(data.source as DraftSource)
    ) {
      return { text: data.text, source: data.source as DraftSource };
    }
    console.error("下書きの応答の形が違う", data);
    return { error: "下書きを作れませんでした。説明文は自分で入れてください" };
  } catch (e) {
    console.error("下書きの取得で通信に失敗", e);
    return {
      error: "通信に失敗しました。説明文は自分で入れるか、もう一度試してください",
    };
  }
}
