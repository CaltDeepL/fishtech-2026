import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lot } from "./auction";
import type { LotInsert } from "./lot";

export type SaveResult = { error?: string };
export type FetchResult = { lots: Lot[]; error?: string };

export const LOTS_LIMIT = 50;

// 戻り値を要求しない insert（.select() を付けない）。購入列は送らない
export async function insertLot(
  client: SupabaseClient,
  row: LotInsert,
): Promise<SaveResult> {
  try {
    const { error } = await client.from("lots").insert(row);
    if (error) {
      // 制約名などの内部情報は画面に出さず、詳細は console に残す
      console.error("lots の insert に失敗", error);
      return { error: "出品できませんでした。入力を確かめてもう一度試してください" };
    }
    return {};
  } catch (e) {
    console.error("lots の insert で通信に失敗", e);
    return {
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

// 新しい順に LOTS_LIMIT 件。値段や状態は持たず、画面側で now から計算する
export async function fetchLots(client: SupabaseClient): Promise<FetchResult> {
  try {
    const { data, error } = await client
      .from("lots")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(LOTS_LIMIT);
    if (error) {
      console.error("lots の取得に失敗", error);
      return {
        lots: [],
        error: "一覧を読み込めませんでした。もう一度試してください",
      };
    }
    return { lots: (data ?? []) as Lot[] };
  } catch (e) {
    console.error("lots の取得で通信に失敗", e);
    return {
      lots: [],
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}
