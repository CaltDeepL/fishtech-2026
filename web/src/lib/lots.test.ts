import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, expect, test, vi } from "vitest";
import type { LotInsert } from "./lot";
import {
  addWant,
  buyLot,
  buyPortion,
  fetchFishCards,
  fetchFishList,
  fetchLot,
  FISH_CARD_COLUMNS,
  FISH_COLUMNS,
  FISH_OFFER_COLUMNS,
  fetchLots,
  fetchWantedFish,
  insertLot,
  LOTS_LIMIT,
  PORTION_COLUMNS,
  uploadPhoto,
  WANTED_COLUMNS,
  SELLER_PROFILE_COLUMNS,
} from "./lots";

const row: LotInsert = {
  seller: "山田水産",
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
  description: "脂がのったノドグロです。",
  shipping_payer: "seller",
  portions: 1,
  photo_url: null,
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  brand: null,
  seller_face_url: null,
};

// DB から返る 1 行（insert した列 + id・購入列・created_at）
const stored = {
  id: "11111111-1111-1111-1111-111111111111",
  ...row,
  buyer: null,
  buyer_region: null,
  buyer_kind: "business",
  sold_price: null,
  sold_at: null,
  created_at: "2026-11-15T12:00:00.000Z",
};

// 出品は 2 段（#66）：from("lots").insert(row).select("id").single()、続けて from("lot_portions").insert(rows)。
// portionResults は、lot_portions の insert の結果を 1 回ごとに順に返す（足りなければ最後の値）
function stubInsert(lotResult: unknown, ...portionResults: unknown[]) {
  const single =
    lotResult instanceof Error
      ? vi.fn().mockRejectedValue(lotResult)
      : vi.fn().mockResolvedValue(lotResult);
  const select = vi.fn().mockReturnValue({ single });
  const lotInsert = vi.fn().mockReturnValue({ select });
  const portionInsert = vi.fn();
  const results = portionResults.length > 0 ? portionResults : [{ error: null }];
  results.forEach((r, i) => {
    if (i === results.length - 1) portionInsert.mockResolvedValue(r);
    else portionInsert.mockResolvedValueOnce(r);
  });
  const from = vi.fn((table: string) =>
    table === "lots" ? { insert: lotInsert } : { insert: portionInsert },
  );
  return {
    client: { from } as unknown as SupabaseClient,
    from,
    lotInsert,
    select,
    portionInsert,
  };
}

const NEW_ID = "22222222-2222-2222-2222-222222222222";

// from("lots").select(...).order(...).limit(n) の連なりだけを持つ client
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

test("lots に渡した行をそのまま insert して id を受け取り、小分けの行（番号 1〜portions）を 1 回で作る（#66）", async () => {
  const { client, from, lotInsert, select, portionInsert } = stubInsert({
    data: { id: NEW_ID },
    error: null,
  });
  expect(await insertLot(client, { ...row, portions: 4 })).toEqual({});
  expect(from).toHaveBeenNthCalledWith(1, "lots");
  expect(lotInsert).toHaveBeenCalledTimes(1);
  expect(lotInsert).toHaveBeenCalledWith({ ...row, portions: 4 });
  expect(select).toHaveBeenCalledWith("id");
  expect(from).toHaveBeenNthCalledWith(2, "lot_portions");
  expect(portionInsert).toHaveBeenCalledTimes(1);
  expect(portionInsert).toHaveBeenCalledWith([
    { lot_id: NEW_ID, no: 1 },
    { lot_id: NEW_ID, no: 2 },
    { lot_id: NEW_ID, no: 3 },
    { lot_id: NEW_ID, no: 4 },
  ]);
});

test("分ける数が 1 でも、小分けの行を 1 つ作る（判定の道は 1 つ）", async () => {
  const { client, portionInsert } = stubInsert({
    data: { id: NEW_ID },
    error: null,
  });
  expect(await insertLot(client, row)).toEqual({});
  expect(portionInsert).toHaveBeenCalledWith([{ lot_id: NEW_ID, no: 1 }]);
});

test("サーバーのエラーは固定文にし、内部の名前を画面に出さない。詳細は console.error。小分けは作らない", async () => {
  const detail = {
    message: 'new row violates check constraint "lots_floor_le_start"',
  };
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, portionInsert } = stubInsert({ data: null, error: detail });
  const result = await insertLot(client, row);
  expect(result.error).toBeTruthy();
  expect(result.registered).toBeUndefined(); // 競りは登録できていない
  expect(result.error).not.toContain("lots_floor_le_start");
  expect(result.error).not.toContain(detail.message);
  expect(consoleError).toHaveBeenCalled();
  expect(portionInsert).not.toHaveBeenCalled();
});

test("通信が失敗（reject）したときも { error } を返す", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubInsert(new TypeError("Failed to fetch"));
  const result = await insertLot(client, row);
  expect(result.error).toContain("通信に失敗しました");
});

test("小分けの行の作成に 1 回失敗しても、もう 1 回試して通れば成功にする", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, portionInsert } = stubInsert(
    { data: { id: NEW_ID }, error: null },
    { error: { message: "timeout" } },
    { error: null },
  );
  expect(await insertLot(client, row)).toEqual({});
  expect(portionInsert).toHaveBeenCalledTimes(2);
});

test("小分けの行の作成に 2 回続けて失敗したら、競りは登録できたことと小分けが無いことを知らせる（内部の名前は出さない）", async () => {
  const detail = {
    message: 'new row violates row-level security policy for table "lot_portions"',
  };
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, portionInsert } = stubInsert(
    { data: { id: NEW_ID }, error: null },
    { error: detail },
  );
  const result = await insertLot(client, row);
  expect(portionInsert).toHaveBeenCalledTimes(2);
  expect(result.error).toContain("小分け");
  expect(result.registered).toBe(true); // 競りは登録できている（画面は一覧を取り直す）
  expect(result.error).not.toContain("row-level");
  expect(consoleError).toHaveBeenCalled();
});

test("小分けの行の作成で通信が途切れたときも、競りは登録できたことと小分けが無いことを知らせる", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, portionInsert } = stubInsert(
    { data: { id: NEW_ID }, error: null },
    { error: null },
  );
  portionInsert.mockReset();
  portionInsert.mockRejectedValue(new TypeError("Failed to fetch"));
  const result = await insertLot(client, row);
  expect(result.error).toContain("小分け");
});

test("fetchLots は新しい順に LOTS_LIMIT 件を、「食べたい」の件数と理由ごとの内訳と一緒に取る", async () => {
  const { client, from, select, order, limit } = stubSelect({
    data: [
      {
        ...stored,
        wants: [{ reason: "sashimi" }, { reason: "sashimi" }, { reason: null }],
      },
    ],
    error: null,
  });
  expect(await fetchLots(client)).toEqual({
    // wants は残さない。件数は理由なしも含め、内訳は理由ありだけ
    lots: [{ ...stored, wants_count: 3, wants_by_reason: { sashimi: 2 } }],
  });
  expect(from).toHaveBeenCalledWith("lots");
  // 小分けの行（#66）も同じ取得で読む（買い手と値段は読まない）
  expect(select).toHaveBeenCalledWith(
    "*, wants(reason), lot_portions(id, no, sold_at)",
  );
  expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
  expect(limit).toHaveBeenCalledWith(LOTS_LIMIT);
});

test("fetchLots：「食べたい」が返らなければ 0 件・内訳なしとして扱う", async () => {
  const { client } = stubSelect({
    data: [
      { ...stored, id: "a", wants: [] },
      { ...stored, id: "b" },
    ],
    error: null,
  });
  const { lots } = await fetchLots(client);
  expect(lots.map((l) => l.wants_count)).toEqual([0, 0]);
  expect(lots.map((l) => l.wants_by_reason)).toEqual([{}, {}]);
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

// 開始 12:00、5000 円 → 600 秒で下限 3000 円（stored と同じ）。12:05 は半分の 4000 円
const NOW = new Date("2026-11-15T12:05:00.000Z");

// 1 回目 from("lots").update(...).in("id", ids).is(...).select(...)、
// 2 回目（0 行のときだけ）from("lots").select("sold_at").in("id", ids)（売れた時刻の配列を返す）
function stubBuy(updateResult: unknown, readResult?: unknown) {
  const select = vi.fn().mockResolvedValue(updateResult);
  const is = vi.fn().mockReturnValue({ select });
  const inIds = vi.fn().mockReturnValue({ is });
  const update = vi.fn().mockReturnValue({ in: inIds });
  const readIn = vi.fn().mockResolvedValue(readResult);
  const readSelect = vi.fn().mockReturnValue({ in: readIn });
  const from = vi
    .fn()
    .mockReturnValueOnce({ update })
    .mockReturnValueOnce({ select: readSelect });
  return {
    client: { from } as unknown as SupabaseClient,
    from,
    update,
    inIds,
    is,
    select,
    readSelect,
    readIn,
  };
}

test("buyLot：売れていない行だけを 1 回の更新で買い、押した瞬間の値段を記録する", async () => {
  const { client, from, update, inIds, is, select } = stubBuy({
    data: [{ id: stored.id }],
    error: null,
  });
  expect(await buyLot(client, stored, "山田鮮魚", NOW, "関東")).toEqual({
    status: "bought",
    price: 4000,
    count: 1,
  });
  expect(from).toHaveBeenCalledTimes(1); // 成功したら読み直さない
  expect(from).toHaveBeenCalledWith("lots");
  expect(update).toHaveBeenCalledWith({
    buyer: "山田鮮魚",
    buyer_region: "関東",
    sold_price: 4000,
    sold_at: NOW.toISOString(),
  });
  expect(inIds).toHaveBeenCalledWith("id", [stored.id]);
  expect(is).toHaveBeenCalledWith("sold_at", null);
  expect(select).toHaveBeenCalledWith("id, sold_price");
});

test("buyLot：DB が値段を決め直したら（0018）、送った値段ではなく DB が記録した値段を返す", async () => {
  const { client, update } = stubBuy({
    data: [{ id: stored.id, sold_price: 3994 }], // 届くまでに少し下がった
    error: null,
  });
  expect(await buyLot(client, stored, "山田鮮魚", NOW, "関東")).toEqual({
    status: "bought",
    price: 3994,
    count: 1,
  });
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ sold_price: 4000 }),
  );
});

test("buyLot：届け先の地域は、渡された値をそのまま buyer_region に記録する（#48）", async () => {
  const { client, update } = stubBuy({
    data: [{ id: stored.id }],
    error: null,
  });
  await buyLot(client, stored, "山田鮮魚", NOW, "九州");
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ buyer_region: "九州" }),
  );
});

test("buyLot：下がり切ったあとは下限価格を記録する", async () => {
  const { client, update } = stubBuy({
    data: [{ id: stored.id }],
    error: null,
  });
  const late = new Date("2026-11-15T12:12:00.000Z"); // 720 秒後
  expect(await buyLot(client, stored, "山田鮮魚", late, "関東")).toEqual({
    status: "bought",
    price: 3000,
    count: 1,
  });
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ sold_price: 3000 }),
  );
});

test("buyLot：更新が 0 行で、読み直すと売れていれば「売り切れ」", async () => {
  const { client, readSelect } = stubBuy(
    { data: [], error: null },
    { data: [{ sold_at: "2026-11-15T12:04:59.000Z" }], error: null },
  );
  expect(await buyLot(client, stored, "山田鮮魚", NOW, "関東")).toEqual({
    status: "sold_out",
  });
  expect(readSelect).toHaveBeenCalledWith("sold_at");
});

test("buyLot：更新が 0 行で、売れていなければ「受付時間外」", async () => {
  const { client } = stubBuy(
    { data: [], error: null },
    { data: [{ sold_at: null }], error: null },
  );
  expect(await buyLot(client, stored, "山田鮮魚", NOW, "関東")).toEqual({
    status: "closed",
  });
});

test("buyLot：サーバーのエラーは固定文にし、内部の名前を画面に出さない。詳細は console.error", async () => {
  const detail = { message: 'permission denied for table "lots"' };
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubBuy({ data: null, error: detail });
  const result = await buyLot(client, stored, "山田鮮魚", NOW, "関東");
  expect(result.status).toBe("error");
  expect(JSON.stringify(result)).not.toContain(detail.message);
  expect(consoleError).toHaveBeenCalled();
});

test("buyLot：読み直しに失敗したときは error（売り切れとは言わない）", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubBuy(
    { data: [], error: null },
    { data: null, error: { message: "boom" } },
  );
  expect((await buyLot(client, stored, "山田鮮魚", NOW, "関東")).status).toBe(
    "error",
  );
});

test("buyLot：通信が失敗（reject）したときも { status: error } を返す", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const select = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  const from = vi.fn().mockReturnValue({
    update: () => ({ in: () => ({ is: () => ({ select }) }) }),
  });
  const result = await buyLot(
    { from } as unknown as SupabaseClient,
    stored,
    "山田鮮魚",
    NOW,
    "関東",
  );
  expect(result).toMatchObject({ status: "error" });
  expect(JSON.stringify(result)).toContain("通信に失敗しました");
});

test("buyLot：業者の購入は buyer_kind を送らない（列の既定 business のまま。0010 より前と同じ更新）", async () => {
  const { client, update } = stubBuy({
    data: [{ id: stored.id }],
    error: null,
  });
  await buyLot(client, stored, "山田鮮魚", NOW, "関東");
  expect(update.mock.calls[0][0]).not.toHaveProperty("buyer_kind");
});

const PORTION = "33333333-3333-3333-3333-333333333333";

test("buyPortion：売れていない小分けだけを、ceil(下限価格 ÷ 分ける数) で、地域と一緒に 1 回の更新で買う（#66）", async () => {
  const { client, from, update, inIds, is, select } = stubBuy({
    data: [{ id: PORTION }],
    error: null,
  });
  // 競りが終わった後（開始 12:00 + 900 秒の後）。値段は時刻に関わらず小分けの値段
  const after = new Date("2026-11-15T12:20:00.000Z");
  const lot = { floor_price: 3001, portions: 4 };
  expect(
    await buyPortion(client, lot, [PORTION], "はなこ", after, "九州"),
  ).toEqual({ status: "bought", price: 751, count: 1 }); // 750.25 → 751
  expect(from).toHaveBeenCalledTimes(1);
  expect(from).toHaveBeenCalledWith("lot_portions");
  expect(update).toHaveBeenCalledWith({
    buyer: "はなこ",
    buyer_region: "九州",
    sold_price: 751,
    sold_at: after.toISOString(),
  });
  expect(update.mock.calls[0][0]).not.toHaveProperty("buyer_kind");
  expect(inIds).toHaveBeenCalledWith("id", [PORTION]);
  expect(is).toHaveBeenCalledWith("sold_at", null);
  expect(select).toHaveBeenCalledWith("id, sold_price");
});

const PORTION_B = "44444444-4444-4444-4444-444444444444";
const PORTION_C = "55555555-5555-5555-5555-555555555555";

test("buyPortion：まとめ買い。選んだ行すべてを 1 回の更新で買い、買えた数を count に入れる（ADR 0007）", async () => {
  const { client, from, update, inIds } = stubBuy({
    data: [{ id: PORTION }, { id: PORTION_B }, { id: PORTION_C }],
    error: null,
  });
  const lot = { floor_price: 3000, portions: 4 };
  expect(
    await buyPortion(
      client,
      lot,
      [PORTION, PORTION_B, PORTION_C],
      "はなこ",
      NOW,
      "関東",
    ),
  ).toEqual({ status: "bought", price: 750, count: 3 });
  expect(from).toHaveBeenCalledTimes(1); // 更新は 1 回だけ
  expect(update).toHaveBeenCalledTimes(1);
  expect(inIds).toHaveBeenCalledWith("id", [PORTION, PORTION_B, PORTION_C]);
});

test("buyPortion：一部が先に売れていたら、買えた分だけが count になる（頼んだ数より少ない）", async () => {
  const { client } = stubBuy({
    data: [{ id: PORTION_B }],
    error: null,
  });
  const lot = { floor_price: 3000, portions: 4 };
  expect(
    await buyPortion(client, lot, [PORTION, PORTION_B], "はなこ", NOW, "関東"),
  ).toEqual({ status: "bought", price: 750, count: 1 });
});

test("buyPortion：買う行が空なら、更新せずに error を返す", async () => {
  const { client, from } = stubBuy({ data: [], error: null });
  const result = await buyPortion(
    client,
    { floor_price: 3000, portions: 4 },
    [],
    "はなこ",
    NOW,
    "関東",
  );
  expect(result.status).toBe("error");
  expect(from).not.toHaveBeenCalled();
});

test("buyPortion：まとめ買いで更新が 0 行：全部売れていれば「売り切れ」、売れていない行があれば「受付時間外」", async () => {
  const lot = { floor_price: 3000, portions: 4 };
  const soldOut = stubBuy(
    { data: [], error: null },
    {
      data: [
        { sold_at: "2026-11-15T12:20:00.000Z" },
        { sold_at: "2026-11-15T12:21:00.000Z" },
      ],
      error: null,
    },
  );
  expect(
    await buyPortion(
      soldOut.client,
      lot,
      [PORTION, PORTION_B],
      "はなこ",
      NOW,
      "関東",
    ),
  ).toEqual({ status: "sold_out" });
  expect(soldOut.readIn).toHaveBeenCalledWith("id", [PORTION, PORTION_B]);
  const closed = stubBuy(
    { data: [], error: null },
    {
      data: [{ sold_at: "2026-11-15T12:20:00.000Z" }, { sold_at: null }],
      error: null,
    },
  );
  expect(
    await buyPortion(
      closed.client,
      lot,
      [PORTION, PORTION_B],
      "はなこ",
      NOW,
      "関東",
    ),
  ).toEqual({ status: "closed" });
});

test("buyPortion：更新が 0 行で、読み直すと売れていれば「売り切れ」、売れていなければ「受付時間外」", async () => {
  const lot = { floor_price: 3000, portions: 1 };
  const soldOut = stubBuy(
    { data: [], error: null },
    { data: [{ sold_at: "2026-11-15T12:20:00.000Z" }], error: null },
  );
  expect(
    await buyPortion(soldOut.client, lot, [PORTION], "はなこ", NOW, "関東"),
  ).toEqual({ status: "sold_out" });
  expect(soldOut.from).toHaveBeenNthCalledWith(2, "lot_portions");
  const closed = stubBuy(
    { data: [], error: null },
    { data: [{ sold_at: null }], error: null },
  );
  expect(
    await buyPortion(closed.client, lot, [PORTION], "はなこ", NOW, "関東"),
  ).toEqual({ status: "closed" });
});

test("buyPortion：サーバーのエラーは固定文にし、通信の失敗も error を返す", async () => {
  const lot = { floor_price: 3000, portions: 2 };
  const detail = {
    message:
      'new row violates row-level security policy for table "lot_portions"',
  };
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubBuy({ data: null, error: detail });
  const result = await buyPortion(client, lot, [PORTION], "はなこ", NOW, "関東");
  expect(result.status).toBe("error");
  expect(JSON.stringify(result)).not.toContain("row-level");

  const select = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  const from = vi.fn().mockReturnValue({
    update: () => ({ in: () => ({ is: () => ({ select }) }) }),
  });
  const failed = await buyPortion(
    { from } as unknown as SupabaseClient,
    lot,
    [PORTION],
    "はなこ",
    NOW,
    "関東",
  );
  expect(JSON.stringify(failed)).toContain("通信に失敗しました");
});

// from("lots").select("*").eq("id", id).maybeSingle() の連なりだけを持つ client
function stubSelectOne(result: unknown) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ select });
  return {
    client: { from } as unknown as SupabaseClient,
    from,
    select,
    eq,
  };
}

test("fetchLot：id で 1 行、消費者ページに要る列だけ取る（購入者・売れた値段は取らない）", async () => {
  const { client, from, select, eq } = stubSelectOne({
    data: stored,
    error: null,
  });
  expect(await fetchLot(client, stored.id)).toEqual({
    lot: { ...stored, wants_count: 0 }, // wants の埋め込みが無ければ 0 件
  });
  expect(from).toHaveBeenCalledWith("lots");
  expect(eq).toHaveBeenCalledWith("id", stored.id);
  // 「食べたい」の件数（人気のバッジ。#52）だけを埋め込みで足す
  expect(select).toHaveBeenCalledWith(`${FISH_OFFER_COLUMNS}, wants(count)`);
  // 小分けの数と売れた分（#66）は、埋め込み（lot_portions(...)）を 1 つの列として末尾に足す
  expect(FISH_OFFER_COLUMNS.endsWith(`, ${PORTION_COLUMNS}`)).toBe(true);
  const columns = FISH_OFFER_COLUMNS.replace(`, ${PORTION_COLUMNS}`, "")
    .split(",")
    .map((c) => c.trim());
  expect(columns).toEqual([
    ...FISH_COLUMNS.split(",").map((c) => c.trim()),
    // 出品者のプロフィール（#51）
    ...SELLER_PROFILE_COLUMNS.split(",").map((c) => c.trim()),
    // 売れ残りを買うのに要る列（#49）。下限価格は、窓が開いているときだけ画面が出す
    "starts_at",
    "duration_sec",
    "floor_price",
    "sold_at",
    "amount_kg",
    "shipping_payer",
    // ブランドのバッジ（#62）
    "brand",
  ]);
  expect(select.mock.calls[0][0]).not.toContain("*");
  expect(select.mock.calls[0][0]).not.toMatch(/buyer|sold_price|start_price/);
});

test("fetchLot：「食べたい」の件数を wants_count にして返す（#52）", async () => {
  const { client } = stubSelectOne({
    data: { ...stored, wants: [{ count: 7 }] },
    error: null,
  });
  const r = await fetchLot(client, stored.id);
  expect(r.lot?.wants_count).toBe(7);
  expect(r.lot).not.toHaveProperty("wants"); // 埋め込みの形は画面に漏らさない
});

test("fetchLot：行が無ければ lot は null（エラーではない）", async () => {
  const { client } = stubSelectOne({ data: null, error: null });
  expect(await fetchLot(client, stored.id)).toEqual({ lot: null });
});

test("fetchLot：取得エラーと通信失敗は error を返し、内部情報は出さない", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const failed = stubSelectOne({
    data: null,
    error: { message: 'relation "lots" does not exist' },
  });
  const r1 = await fetchLot(failed.client, stored.id);
  expect(r1.lot).toBeNull();
  expect(r1.error).toBeTruthy();
  expect(r1.error).not.toContain("relation");

  const throwing = {
    from: () => {
      throw new Error("network");
    },
  } as unknown as SupabaseClient;
  const r2 = await fetchLot(throwing, stored.id);
  expect(r2.lot).toBeNull();
  expect(r2.error).toBeTruthy();
});

const DEVICE = "33333333-3333-4333-8333-333333333333";

// from("wants").insert(row) だけを持つ client。.select() を呼ぶと TypeError で気づける
function stubWants(insert: ReturnType<typeof vi.fn>) {
  const from = vi.fn().mockReturnValue({ insert });
  return { client: { from } as unknown as SupabaseClient, from };
}

test("addWant：lot_id と device_id だけを wants に insert する", async () => {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const { client, from } = stubWants(insert);
  expect(await addWant(client, stored.id, DEVICE)).toEqual({ status: "added" });
  expect(from).toHaveBeenCalledWith("wants");
  expect(insert).toHaveBeenCalledWith({ lot_id: stored.id, device_id: DEVICE });
});

test("addWant：理由を選んだときは reason も insert する", async () => {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const { client } = stubWants(insert);
  expect(await addWant(client, stored.id, DEVICE, "sashimi")).toEqual({
    status: "added",
  });
  expect(insert).toHaveBeenCalledWith({
    lot_id: stored.id,
    device_id: DEVICE,
    reason: "sashimi",
  });
});

test("addWant：一意制約違反（23505）は、すでに記録済みとして扱う", async () => {
  const insert = vi.fn().mockResolvedValue({ error: { code: "23505" } });
  const { client } = stubWants(insert);
  expect(await addWant(client, stored.id, DEVICE)).toEqual({
    status: "already",
  });
});

test("addWant：ほかのエラーと通信失敗は error。内部情報は出さない", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const insert = vi.fn().mockResolvedValue({
    error: { code: "23503", message: "wants_lot_id_fkey" },
  });
  const r1 = await addWant(stubWants(insert).client, stored.id, DEVICE);
  expect(r1.status).toBe("error");
  if (r1.status === "error") expect(r1.error).not.toContain("fkey");

  const r2 = await addWant(
    stubWants(vi.fn().mockRejectedValue(new Error("network"))).client,
    stored.id,
    DEVICE,
  );
  expect(r2.status).toBe("error");
});

test("fetchFishList は FISH_COLUMNS だけを、新しい順に LOTS_LIMIT 件取る（値段・購入者の列は選ばない）", async () => {
  const fish = { id: stored.id, seller: "山田水産", species: "ノドグロ" };
  const { client, from, select, order, limit } = stubSelect({
    data: [fish],
    error: null,
  });
  expect(await fetchFishList(client)).toEqual({ lots: [fish] });
  expect(from).toHaveBeenCalledWith("lots");
  expect(select).toHaveBeenCalledWith(FISH_COLUMNS);
  expect(FISH_COLUMNS).not.toMatch(/price|buyer|sold|shipping/);
  expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
  expect(limit).toHaveBeenCalledWith(LOTS_LIMIT);
});

test("fetchFishList：サーバーのエラーは固定文にする", async () => {
  const detail = { message: 'permission denied for table "lots"' };
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubSelect({ data: null, error: detail });
  const result = await fetchFishList(client);
  expect(result.lots).toEqual([]);
  expect(result.error).toBeTruthy();
  expect(result.error).not.toContain(detail.message);
});

test("fetchFishList：通信が失敗（reject）したときも { lots: [], error } を返す", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const limit = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  const from = vi.fn().mockReturnValue({
    select: () => ({ order: () => ({ limit }) }),
  });
  const result = await fetchFishList({ from } as unknown as SupabaseClient);
  expect(result.lots).toEqual([]);
  expect(result.error).toContain("通信に失敗しました");
});

test("fetchFishCards は魚の情報・出品時刻・食べたいの件数だけを取り、件数を wants_count にする（値段・購入者の列は選ばない）", async () => {
  const fish = {
    id: stored.id,
    seller: "山田水産",
    species: "ノドグロ",
    created_at: stored.created_at,
  };
  const { client, select, order, limit } = stubSelect({
    data: [
      { ...fish, wants: [{ count: 4 }] },
      { ...fish, id: "b", wants: [] },
    ],
    error: null,
  });
  expect(await fetchFishCards(client)).toEqual({
    lots: [
      { ...fish, wants_count: 4 },
      { ...fish, id: "b", wants_count: 0 },
    ],
  });
  const columns = String(vi.mocked(select).mock.calls[0][0]);
  expect(columns).toBe(`${FISH_CARD_COLUMNS}, wants(count)`);
  // 「いま買える」の印に要る列（#49）。値段と買い手は取らない
  expect(FISH_CARD_COLUMNS).toBe(
    `${FISH_COLUMNS}, ${SELLER_PROFILE_COLUMNS}, created_at, starts_at, duration_sec, sold_at, brand, amount_kg, ${PORTION_COLUMNS}`,
  );
  // 魚の量（#65）は一覧に載せるが、対話の材料（FISH_COLUMNS）には足さない
  expect(FISH_CARD_COLUMNS).toContain("amount_kg");
  expect(FISH_COLUMNS).not.toContain("amount_kg");
  // ブランド（#62）は一覧に載せるが、対話の材料（FISH_COLUMNS）には足さない
  expect(FISH_CARD_COLUMNS).toContain("brand");
  expect(FISH_COLUMNS).not.toContain("brand");
  // 出品者のプロフィール（#51）の列は一覧に載せるが、対話の材料（FISH_COLUMNS）には足さない
  expect(FISH_CARD_COLUMNS).toContain("seller_face_url");
  expect(FISH_COLUMNS).not.toMatch(/seller_(boat|method|note|face_url)/);
  expect(columns).not.toMatch(/price|buyer|sold_price/);
  expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
  expect(limit).toHaveBeenCalledWith(LOTS_LIMIT);
});

test("fetchFishCards：サーバーのエラーは固定文にする", async () => {
  const detail = { message: 'permission denied for table "lots"' };
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubSelect({ data: null, error: detail });
  const result = await fetchFishCards(client);
  expect(result.lots).toEqual([]);
  expect(result.error).toBeTruthy();
  expect(result.error).not.toContain(detail.message);
});

// ── fetchWantedFish（#48）────────────────────────────────────

// from("lots").select(...).in("id", ids).order(...).limit(n) の連なりだけを持つ client
function stubSelectIn(result: unknown) {
  const limit = vi.fn().mockResolvedValue(result);
  const order = vi.fn().mockReturnValue({ limit });
  const inFn = vi.fn().mockReturnValue({ order });
  const select = vi.fn().mockReturnValue({ in: inFn });
  const from = vi.fn().mockReturnValue({ select });
  return {
    client: { from } as unknown as SupabaseClient,
    from,
    select,
    inFn,
    order,
    limit,
  };
}

test("WANTED_COLUMNS は魚の情報に buyer・buyer_region・sold_at・starts_at・duration_sec と小分けの残り（#66）だけを足した列で、値段の列を含まない", () => {
  expect(WANTED_COLUMNS.endsWith(`, ${PORTION_COLUMNS}`)).toBe(true);
  const columns = WANTED_COLUMNS.replace(`, ${PORTION_COLUMNS}`, "")
    .split(",")
    .map((c) => c.trim());
  expect(columns).toEqual([
    ...FISH_COLUMNS.split(",").map((c) => c.trim()),
    "buyer",
    "buyer_region",
    "sold_at",
    "starts_at",
    "duration_sec",
  ]);
  expect(WANTED_COLUMNS).not.toMatch(/price|shipping|\*/);
  // 購入者の列を持たない FISH_COLUMNS（対話の材料）は変えない
  expect(FISH_COLUMNS).not.toMatch(/buyer|sold/);
});

test("fetchWantedFish：渡された id の魚を、WANTED_COLUMNS だけで新しい順に取る", async () => {
  const wanted = { id: "a", species: "ノドグロ", buyer: null };
  const { client, from, select, inFn, order, limit } = stubSelectIn({
    data: [wanted],
    error: null,
  });
  expect(await fetchWantedFish(client, ["a", "b"])).toEqual({ lots: [wanted] });
  expect(from).toHaveBeenCalledWith("lots");
  expect(select).toHaveBeenCalledWith(WANTED_COLUMNS);
  expect(inFn).toHaveBeenCalledWith("id", ["a", "b"]);
  expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
  expect(limit).toHaveBeenCalledWith(LOTS_LIMIT);
});

test("fetchWantedFish：id が空なら通信しない", async () => {
  const { client, from } = stubSelectIn({ data: [], error: null });
  expect(await fetchWantedFish(client, [])).toEqual({ lots: [] });
  expect(from).not.toHaveBeenCalled();
});

test("fetchWantedFish：id は新しい LOTS_LIMIT 件までに絞る（URL が長くなりすぎない）", async () => {
  const ids = Array.from({ length: LOTS_LIMIT + 10 }, (_, i) => `id-${i}`);
  const { client, inFn } = stubSelectIn({ data: [], error: null });
  await fetchWantedFish(client, ids);
  expect(inFn).toHaveBeenCalledWith("id", ids.slice(-LOTS_LIMIT));
});

test("fetchWantedFish：サーバーのエラーは固定文にし、詳細は console.error", async () => {
  const detail = { message: 'permission denied for table "lots"' };
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = stubSelectIn({ data: null, error: detail });
  const result = await fetchWantedFish(client, ["a"]);
  expect(result.lots).toEqual([]);
  expect(result.error).toBeTruthy();
  expect(result.error).not.toContain(detail.message);
  expect(consoleError).toHaveBeenCalled();
});

test("fetchWantedFish：通信が失敗（reject）したときも { lots: [], error } を返す", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const limit = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  const from = vi.fn().mockReturnValue({
    select: () => ({ in: () => ({ order: () => ({ limit }) }) }),
  });
  const result = await fetchWantedFish({ from } as unknown as SupabaseClient, [
    "a",
  ]);
  expect(result.lots).toEqual([]);
  expect(result.error).toContain("通信に失敗しました");
});

// ── uploadPhoto（#47）────────────────────────────────────────

const PHOTO_ID = "22222222-2222-4222-8222-222222222222";
const PUBLIC_URL = `https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/${PHOTO_ID}.jpg`;

// storage.from(bucket).upload(path, blob, opts) と getPublicUrl(path) だけを持つ client
function stubStorage(upload: ReturnType<typeof vi.fn>) {
  const getPublicUrl = vi
    .fn()
    .mockReturnValue({ data: { publicUrl: PUBLIC_URL } });
  const fromBucket = vi.fn().mockReturnValue({ upload, getPublicUrl });
  return {
    client: { storage: { from: fromBucket } } as unknown as SupabaseClient,
    fromBucket,
    getPublicUrl,
  };
}

const jpeg = () => new Blob([new Uint8Array(10)], { type: "image/jpeg" });

test("uploadPhoto：lot-photos に <uuid>.jpg を JPEG で置き、公開 URL を返す", async () => {
  const upload = vi
    .fn()
    .mockResolvedValue({ data: { path: "x" }, error: null });
  const { client, fromBucket, getPublicUrl } = stubStorage(upload);
  const blob = jpeg();
  expect(await uploadPhoto(client, blob, PHOTO_ID)).toEqual({
    url: PUBLIC_URL,
  });
  expect(fromBucket).toHaveBeenCalledWith("lot-photos");
  expect(upload).toHaveBeenCalledWith(`${PHOTO_ID}.jpg`, blob, {
    contentType: "image/jpeg",
    upsert: false, // 同じ名前を上書きしない
  });
  expect(getPublicUrl).toHaveBeenCalledWith(`${PHOTO_ID}.jpg`);
});

test("uploadPhoto：名前を渡さなければ、毎回違う uuid.jpg にする", async () => {
  const upload = vi
    .fn()
    .mockResolvedValue({ data: { path: "x" }, error: null });
  const { client } = stubStorage(upload);
  await uploadPhoto(client, jpeg());
  await uploadPhoto(client, jpeg());
  const [a, b] = upload.mock.calls.map((c) => c[0] as string);
  expect(a).toMatch(/^[0-9a-f-]{36}\.jpg$/);
  expect(a).not.toBe(b);
});

test("uploadPhoto：サーバーのエラーは固定文にし、内部の名前を画面に出さない。詳細は console.error", async () => {
  const upload = vi.fn().mockResolvedValue({
    data: null,
    error: { message: "new row violates row-level security policy" },
  });
  const { client } = stubStorage(upload);
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await uploadPhoto(client, jpeg(), PHOTO_ID);
  expect(result).toEqual({ error: expect.stringContaining("写真") });
  expect(JSON.stringify(result)).not.toMatch(/row-level|policy/);
  expect(spy).toHaveBeenCalled();
  spy.mockRestore();
});

test("uploadPhoto：通信が失敗（reject）したときも { error } を返す", async () => {
  const upload = vi.fn().mockRejectedValue(new Error("network"));
  const { client } = stubStorage(upload);
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await uploadPhoto(client, jpeg(), PHOTO_ID);
  expect(result).toEqual({ error: expect.stringContaining("通信に失敗") });
  spy.mockRestore();
});

test("PORTION_COLUMNS：小分けの数と、小分けの行（id・番号・売れた時刻）だけ。買い手と値段は読まない（#66）", () => {
  expect(PORTION_COLUMNS).toBe("portions, lot_portions(id, no, sold_at)");
  expect(PORTION_COLUMNS).not.toMatch(/buyer|price/);
});
