import { handleDraftRequest } from "./_lib/handler.ts";

// 出品の説明文の下書き。LLM のキーはここ（サーバー）の環境変数だけで使い、ブラウザには出さない
// POST だけを export するので、ほかのメソッドは Vercel が 405 を返す
export function POST(request: Request): Promise<Response> {
  return handleDraftRequest(request, { fetchFn: fetch, env: process.env });
}
