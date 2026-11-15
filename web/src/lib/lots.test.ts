import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, expect, test, vi } from "vitest";
import type { LotInsert } from "./lot";
import { fetchLots, insertLot, LOTS_LIMIT } from "./lots";

const row: LotInsert = {
  species: "ノドグロ",
  amount_kg: 2.5,
  method: "神経締め",
  origin: "石川県",
  landed_at: "2026-11-15T05:30:00.000Z",
  start_price: 5000,
  floor_price: 3000,
  starts_at: "2026-11-15T12:00:00.000Z",
  duration_sec: 900,
  decline_sec: 600,
};

// DB から返る 1 行（insert した列 + id・購入列・created_at）
const stored = {
  id: "11111111-1111-1111-1111-111111111111",
  ...row,
  buyer: null,
  sold_price: null,
  sold_at: null,
  created_at: "2026-11-15T12:00:00.000Z",
};

// from("lots").insert(row) だけを持つ client。.select() を呼ぶと TypeError で気づける
function stubClient(insert: ReturnType<typeof vi.fn>) {
  const from = vi.fn().mockReturnValue({ insert });
  return { client: { from } as unknown as SupabaseClient, from };
}

// from("lots").select("*").order(...).limit(n) の連なりだけを持つ client
function stubSelect(result: unknown) {
  const limit = vi.fn().mockResolvedValue(result);
  const order = vi.fn().mockReturnValue({ limit });
  const select = vi.fn().mockReturnValue({ order });
  const from = vi.fn().mockReturnValue({ select });
  return {
    client: { from } as unknown as SupabaseClient,
    from,
    select,
    order,
    limit,
  };
}

afterEach(() => vi.restoreAllMocks());

test("lots に渡した行をそのまま insert し、.select() は呼ばない", async () => {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const { client, from } = stubClient(insert);
  expect(await insertLot(client, row)).toEqual({});
  expect(from).toHaveBeenCalledWith("lots");
  expect(insert).toHaveBeenCalledTimes(1);
  expect(insert).toHaveBeenCalledWith(row);
});

test("サーバーのエラーは固定文にし、内部の名前を画面に出さない。詳細は console.error", async () => {
  const detail = {
    message: 'new row violates check constraint "lots_floor_le_start"',
  };
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubClient(vi.fn().mockResolvedValue({ error: detail }));
  const result = await insertLot(client, row);
  expect(result.error).toBeTruthy();
  expect(result.error).not.toContain("lots_floor_le_start");
  expect(result.error).not.toContain(detail.message);
  expect(consoleError).toHaveBeenCalled();
});

test("通信が失敗（reject）したときも { error } を返す", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubClient(
    vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
  );
  const result = await insertLot(client, row);
  expect(result.error).toContain("通信に失敗しました");
});

test("fetchLots は新しい順に LOTS_LIMIT 件を取り、行をそのまま返す", async () => {
  const { client, from, select, order, limit } = stubSelect({
    data: [stored],
    error: null,
  });
  expect(await fetchLots(client)).toEqual({ lots: [stored] });
  expect(from).toHaveBeenCalledWith("lots");
  expect(select).toHaveBeenCalledWith("*");
  expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
  expect(limit).toHaveBeenCalledWith(LOTS_LIMIT);
});

test("fetchLots：サーバーのエラーは固定文にし、内部の名前を画面に出さない", async () => {
  const detail = { message: 'permission denied for table "lots"' };
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubSelect({ data: null, error: detail });
  const result = await fetchLots(client);
  expect(result.lots).toEqual([]);
  expect(result.error).toBeTruthy();
  expect(result.error).not.toContain(detail.message);
  expect(consoleError).toHaveBeenCalled();
});

test("fetchLots：通信が失敗（reject）したときも { lots: [], error } を返す", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const limit = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  const from = vi.fn().mockReturnValue({
    select: () => ({ order: () => ({ limit }) }),
  });
  const result = await fetchLots({ from } as unknown as SupabaseClient);
  expect(result.lots).toEqual([]);
  expect(result.error).toContain("通信に失敗しました");
});
