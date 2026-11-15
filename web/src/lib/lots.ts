import type { SupabaseClient } from "@supabase/supabase-js";
import type { LotInsert } from "./lot";

export type SaveResult = { error?: string };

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
