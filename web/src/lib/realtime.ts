import type { SupabaseClient } from "@supabase/supabase-js";

// 10 台が同時に押すと合図が続けて届く。最後の合図からこの時間待って、取り直しを 1 回にまとめる
export const CHANGE_DEBOUNCE_MS = 300;

let seq = 0;

// lots（出品・購入）と wants（「食べたい」）と lot_portions（小分けの購入。#66）の変更を「変わった」の合図としてだけ受け、onChange を呼ぶ。
// 中身は使わず、画面は fetchLots で取り直す（取りこぼしても次の取り直しで正しい値に戻る）。
// 購読が（再）成立したときも呼び、切断中の変更を埋める。戻り値で購読を解除する
export function subscribeLotChanges(
  client: SupabaseClient,
  onChange: () => void,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false; // 解除のあとに届いた SUBSCRIBED などで、取り直さない
  const notify = () => {
    if (closed) return;
    clearTimeout(timer);
    timer = setTimeout(onChange, CHANGE_DEBOUNCE_MS);
  };

  // 同じ名前だと、解除し終わる前の古いチャネルが返る（StrictMode の張り直しなど）。購読ごとに名前を変える
  const channel = client
    .channel(`lot-changes-${++seq}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "lots" },
      notify,
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "wants" },
      notify,
    )
    // 小分けが売れた（#66）。残り n / m が減る
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "lot_portions" },
      notify,
    )
    .subscribe((status, err) => {
      if (status === "SUBSCRIBED") notify();
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        // 再接続は realtime-js が続ける。成立したら SUBSCRIBED で取り直す
        console.error("リアルタイムの購読に失敗", status, err);
      }
    });

  return () => {
    closed = true;
    clearTimeout(timer);
    void client.removeChannel(channel);
  };
}
