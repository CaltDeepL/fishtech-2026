import type { FishInfo, Lot } from "../../src/lib/auction.ts";
import {
  answerQuestion,
  buyerContext,
  consumerContext,
  NO_LOTS_TEXT,
  parseAskInput,
  type Audience,
} from "./ask.ts";
import { PROVIDERS, type Deps, type Provider } from "./providers.ts";

const BODY_MAX_BYTES = 2048; // 入力は 3 項目だけ。これを超える本文は断る

// 魚の取得は呼び出し側（api/ask.ts）が注入する。業者版は Lot、消費者版は FishInfo（値段・購入者の列なし）
export type LoadLots = (
  audience: Audience,
) => Promise<{ lots: Lot[] | FishInfo[]; error?: string }>;

export type AskDeps = Deps & { loadLots: LoadLots; now: () => Date };

// LLM_PROVIDER は主にするほう。未設定や知らない値は claude
function primaryProvider(value: string | undefined): Provider {
  return PROVIDERS.find((p) => p === value) ?? "claude";
}

export async function handleAskRequest(
  request: Request,
  deps: AskDeps,
): Promise<Response> {
  // 申告された大きさで先に断り、読んだあとにも確かめる（申告は偽れる）
  const declared = Number(request.headers.get("content-length") ?? 0);
  const raw = declared > BODY_MAX_BYTES ? "" : await request.text();
  if (declared > BODY_MAX_BYTES || new TextEncoder().encode(raw).length > BODY_MAX_BYTES) {
    return Response.json({ error: "too large" }, { status: 413 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }
  const input = parseAskInput(body);
  if (!input) return Response.json({ error: "invalid input" }, { status: 400 });

  // 材料はサーバーが DB から取る（クライアントから受け取らない）
  const loaded = await deps.loadLots(input.audience);
  if (loaded.error) {
    console.error("魚の取得に失敗", loaded.error);
    return Response.json({ error: "lots unavailable" }, { status: 502 });
  }
  if (loaded.lots.length === 0) {
    return Response.json({ text: NO_LOTS_TEXT, source: "template" });
  }

  const context =
    input.audience === "buyer"
      ? buyerContext(loaded.lots as Lot[], deps.now(), input.lotId)
      : consumerContext(loaded.lots as FishInfo[], input.lotId);
  const result = await answerQuestion(
    primaryProvider(deps.env.LLM_PROVIDER),
    { context, question: input.question },
    deps,
  );
  return Response.json(result);
}
