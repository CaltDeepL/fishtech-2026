import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CHANGE_DEBOUNCE_MS, subscribeLotChanges } from "./realtime";

type Handler = { filter: Record<string, string>; cb: () => void };

// channel(name).on(...).on(...).subscribe(cb) の連なりだけを持つ client
function stubRealtime() {
  const handlers: Handler[] = [];
  let status: ((s: string) => void) | undefined;
  const channel = {
    on: vi.fn((_type: string, filter: Handler["filter"], cb: () => void) => {
      handlers.push({ filter, cb });
      return channel;
    }),
    subscribe: vi.fn((cb: (s: string) => void) => {
      status = cb;
      return channel;
    }),
  };
  const client = {
    channel: vi.fn().mockReturnValue(channel),
    removeChannel: vi.fn().mockResolvedValue("ok"),
  };
  return {
    client: client as unknown as SupabaseClient,
    channelFn: client.channel,
    removeChannel: client.removeChannel,
    channel,
    handlers,
    emit: (table: string) =>
      handlers.filter((h) => h.filter.table === table).forEach((h) => h.cb()),
    setStatus: (s: string) => status?.(s),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("lots の全イベントと wants の INSERT と lot_portions の全イベント（#66）を、1 本のチャネルで購読する", () => {
  const { client, channel, handlers } = stubRealtime();
  subscribeLotChanges(client, vi.fn());
  expect(channel.on).toHaveBeenCalledTimes(3);
  expect(handlers.map((h) => h.filter)).toEqual([
    { event: "*", schema: "public", table: "lots" },
    { event: "INSERT", schema: "public", table: "wants" },
    { event: "*", schema: "public", table: "lot_portions" },
  ]);
  expect(channel.subscribe).toHaveBeenCalledTimes(1);
});

test("購読ごとにチャネル名を変える（解除が終わる前の古いチャネルを掴まない）", () => {
  const { client, channelFn } = stubRealtime();
  subscribeLotChanges(client, vi.fn())();
  subscribeLotChanges(client, vi.fn());
  const [first, second] = channelFn.mock.calls.map((c) => c[0]);
  expect(first).not.toBe(second);
});

test("サーバーが postgres_changes の購読を始めてから SUBSCRIBED を受ける（wait: true）", () => {
  const { client, channelFn } = stubRealtime();
  subscribeLotChanges(client, vi.fn());
  expect(channelFn.mock.calls[0][1]).toEqual({
    config: { postgres_changes_options: { wait: true } },
  });
});

test("合図はまとめて、少し待ってから 1 回だけ onChange を呼ぶ", () => {
  const { client, emit } = stubRealtime();
  const onChange = vi.fn();
  subscribeLotChanges(client, onChange);
  for (let i = 0; i < 10; i++) emit("wants"); // 10 台が同時に「食べたい」
  emit("lots");
  expect(onChange).not.toHaveBeenCalled();
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  expect(onChange).toHaveBeenCalledTimes(1);
});

test("間を置いた合図は、それぞれ onChange を呼ぶ", () => {
  const { client, emit } = stubRealtime();
  const onChange = vi.fn();
  subscribeLotChanges(client, onChange);
  emit("lots");
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  emit("wants");
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  expect(onChange).toHaveBeenCalledTimes(2);
});

test("購読が成立（再接続を含む）したら取り直す。切断中の取りこぼしを埋める", () => {
  const { client, setStatus } = stubRealtime();
  const onChange = vi.fn();
  subscribeLotChanges(client, onChange);
  setStatus("SUBSCRIBED");
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  expect(onChange).toHaveBeenCalledTimes(1);
  setStatus("SUBSCRIBED");
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  expect(onChange).toHaveBeenCalledTimes(2);
});

test("購読の失敗は console.error に残し、onChange は呼ばない", () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, setStatus } = stubRealtime();
  const onChange = vi.fn();
  subscribeLotChanges(client, onChange);
  setStatus("CHANNEL_ERROR");
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  expect(onChange).not.toHaveBeenCalled();
  expect(consoleError).toHaveBeenCalled();
});

test("解除するとチャネルを外し、待っている合図も捨てる", () => {
  const { client, emit, removeChannel, channel } = stubRealtime();
  const onChange = vi.fn();
  const unsubscribe = subscribeLotChanges(client, onChange);
  emit("lots");
  unsubscribe();
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  expect(onChange).not.toHaveBeenCalled();
  expect(removeChannel).toHaveBeenCalledWith(channel);
});

test("解除のあとに届いた SUBSCRIBED や合図では、onChange を呼ばない", () => {
  const { client, emit, setStatus } = stubRealtime();
  const onChange = vi.fn();
  subscribeLotChanges(client, onChange)();
  setStatus("SUBSCRIBED"); // StrictMode の張り直しで、join の応答が解除より遅れて届く
  emit("lots");
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  expect(onChange).not.toHaveBeenCalled();
});

test("小分けが売れた（lot_portions の更新）合図でも、まとめて onChange を呼ぶ（#66）", () => {
  const { client, emit } = stubRealtime();
  const onChange = vi.fn();
  subscribeLotChanges(client, onChange);
  emit("lot_portions");
  emit("lot_portions");
  expect(onChange).not.toHaveBeenCalled();
  vi.advanceTimersByTime(CHANGE_DEBOUNCE_MS);
  expect(onChange).toHaveBeenCalledTimes(1);
});
