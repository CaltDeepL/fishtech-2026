import { handleAskRequest } from "./_lib/handler.ts";
import { makeLoadLots } from "./_lib/loader.ts";

// 購入者向けの対話（#32）。LLM のキーはここ（サーバー）の環境変数だけで使い、ブラウザには出さない
// POST だけを export するので、ほかのメソッドは Vercel が 405 を返す
export function POST(request: Request): Promise<Response> {
  return handleAskRequest(request, {
    fetchFn: fetch,
    env: process.env,
    loadLots: makeLoadLots(process.env),
    now: () => new Date(),
  });
}
