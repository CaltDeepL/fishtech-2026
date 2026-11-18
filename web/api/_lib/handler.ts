import { generateDraft, parseDraftInput } from "./draft.ts";
import type { Deps, Provider } from "./providers.ts";

const BODY_MAX_BYTES = 2048; // 入力は 3 項目だけ。大きな本文は読まずに断る

// LLM_PROVIDER は主にするほう。未設定や知らない値は gemini
function primaryProvider(value: string | undefined): Provider {
  return value === "groq" ? "groq" : "gemini";
}

export async function handleDraftRequest(
  request: Request,
  deps: Deps,
): Promise<Response> {
  const raw = await request.text();
  if (raw.length > BODY_MAX_BYTES) {
    return Response.json({ error: "too large" }, { status: 413 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }
  const input = parseDraftInput(body);
  if (!input) return Response.json({ error: "invalid input" }, { status: 400 });

  const result = await generateDraft(
    primaryProvider(deps.env.LLM_PROVIDER),
    input,
    deps,
  );
  return Response.json(result);
}
