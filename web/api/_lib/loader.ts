import { createClient } from "@supabase/supabase-js";
import { fetchFishList, fetchLots } from "../../src/lib/lots.ts";
import type { Env } from "./providers.ts";
import type { LoadLots } from "./handler.ts";

// Supabase の URL と anon key は、画面と同じ VITE_ の値を読む（Vercel の環境変数は Functions にも渡る）。
// anon は誰でも読める値。service_role は使わない
export function makeLoadLots(env: Env): LoadLots {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_ANON_KEY;
  return async (audience) => {
    if (!url || !key) return { lots: [], error: "Supabase の接続先が未設定" };
    const client = createClient(url, key, { auth: { persistSession: false } });
    return audience === "buyer" ? fetchLots(client) : fetchFishList(client);
  };
}
