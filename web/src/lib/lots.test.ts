import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, expect, test, vi } from "vitest";
import type { LotInsert } from "./lot";
import { insertLot } from "./lots";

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
};

// from("lots").insert(row) だけを持つ client。.select() を呼ぶと TypeError で気づける
function stubClient(insert: ReturnType<typeof vi.fn>) {
  const from = vi.fn().mockReturnValue({ insert });
  return { client: { from } as unknown as SupabaseClient, from };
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
