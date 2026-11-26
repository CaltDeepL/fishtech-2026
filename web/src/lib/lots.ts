import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LOTS_LIMIT,
  currentPrice,
  type FishCard,
  type FishInfo,
  type Lot,
  type WantedFish,
} from "./auction.ts";
import type { LotInsert } from "./lot.ts";
import { PHOTO_BUCKET, photoPath } from "./photo.ts";
import type { Region } from "./shipping.ts";

export type SaveResult = { error?: string };
export type FetchResult = { lots: Lot[]; error?: string };

// 定義は auction.ts（画面の部品が、lots.ts をモックしたテストでも読めるようにするため）
export { LOTS_LIMIT };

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
      return {
        error: "出品できませんでした。入力を確かめてもう一度試してください",
      };
    }
    return {};
  } catch (e) {
    console.error("lots の insert で通信に失敗", e);
    return {
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

export type UploadPhotoResult = { url: string } | { error: string };

// 縮めた JPEG（photo.ts の resizeToJpeg）を公開バケットに置き、公開 URL を返す（#47）。
// 名前は毎回新しい uuid（上書きしない）。出品に失敗しても置いた写真は残る：消す権限を持たせない（ADR 0004）
export async function uploadPhoto(
  client: SupabaseClient,
  blob: Blob,
  id: string = crypto.randomUUID(),
): Promise<UploadPhotoResult> {
  const path = photoPath(id);
  try {
    const bucket = client.storage.from(PHOTO_BUCKET);
    const { error } = await bucket.upload(path, blob, {
      contentType: "image/jpeg",
      upsert: false,
    });
    if (error) {
      console.error("写真のアップロードに失敗", error);
      return {
        error:
          "写真を送れませんでした。写真を外すか、もう一度試してください",
      };
    }
    return { url: bucket.getPublicUrl(path).data.publicUrl };
  } catch (e) {
    console.error("写真のアップロードで通信に失敗", e);
    return {
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

// wants(count) は PostgREST の埋め込み集計。[{ count }] の形で返る
type LotRow = Omit<Lot, "wants_count"> & { wants?: { count: number }[] };

// 新しい順に LOTS_LIMIT 件。値段や状態は持たず、画面側で now から計算する。
// 「食べたい」の件数も同じ取得で数える（#11 のリアルタイム表示は、この取得を取り直す）
export async function fetchLots(client: SupabaseClient): Promise<FetchResult> {
  try {
    const { data, error } = await client
      .from("lots")
      .select("*, wants(count)")
      .order("created_at", { ascending: false })
      .limit(LOTS_LIMIT);
    if (error) {
      console.error("lots の取得に失敗", error);
      return {
        lots: [],
        error: "一覧を読み込めませんでした。もう一度試してください",
      };
    }
    const lots = ((data ?? []) as LotRow[]).map(({ wants, ...lot }): Lot => ({
      ...lot,
      wants_count: wants?.[0]?.count ?? 0,
    }));
    return { lots };
  } catch (e) {
    console.error("lots の取得で通信に失敗", e);
    return {
      lots: [],
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

export type FetchFishListResult = { lots: FishInfo[]; error?: string };

// 購入者向けの対話（#32）の消費者版が使う、魚の情報だけの一覧。値段・購入者・購入の状態の列は選ばない
export async function fetchFishList(
  client: SupabaseClient,
): Promise<FetchFishListResult> {
  try {
    const { data, error } = await client
      .from("lots")
      .select(FISH_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(LOTS_LIMIT);
    if (error) {
      console.error("lots の一覧（魚の情報だけ）の取得に失敗", error);
      return {
        lots: [],
        error: "一覧を読み込めませんでした。もう一度試してください",
      };
    }
    return { lots: (data ?? []) as FishInfo[] };
  } catch (e) {
    console.error("lots の一覧（魚の情報だけ）の取得で通信に失敗", e);
    return {
      lots: [],
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

export type FetchFishCardsResult = { lots: FishCard[]; error?: string };

// 消費者版の魚の一覧（画面）。魚の情報に「食べたい」の件数（人気順に使う）と出品時刻を足す。
// 値段・購入者・購入の状態の列は選ばない。対話（API）の材料は fetchFishList のまま
export async function fetchFishCards(
  client: SupabaseClient,
): Promise<FetchFishCardsResult> {
  try {
    const { data, error } = await client
      .from("lots")
      .select(`${FISH_COLUMNS}, created_at, wants(count)`)
      .order("created_at", { ascending: false })
      .limit(LOTS_LIMIT);
    if (error) {
      console.error("lots の一覧（消費者版）の取得に失敗", error);
      return {
        lots: [],
        error: "一覧を読み込めませんでした。もう一度試してください",
      };
    }
    type Row = Omit<FishCard, "wants_count"> & { wants?: { count: number }[] };
    const lots = ((data ?? []) as unknown as Row[]).map(
      ({ wants, ...fish }): FishCard => ({
        ...fish,
        wants_count: wants?.[0]?.count ?? 0,
      }),
    );
    return { lots };
  } catch (e) {
    console.error("lots の一覧（消費者版）の取得で通信に失敗", e);
    return {
      lots: [],
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

export type BuyResult =
  | { status: "bought"; price: number }
  | { status: "sold_out" } // 先に誰かが買った
  | { status: "closed" } // 売れていないのに更新できなかった（受付時間外。画面と DB の時計のずれなど）
  | { status: "error"; error: string };

type BuyTarget = Pick<
  Lot,
  "id" | "start_price" | "floor_price" | "starts_at" | "decline_sec"
>;

// 「売れていない行だけを更新する」1 回の更新で買う。届け先の地域（region）も一緒に記録する（#48）。（先着 1 人は DB が守る：RLS の lots_buy）。
// 値段は押した瞬間（now）の currentPrice を記録する。
// 更新が 0 行のときだけ sold_at を読み直し、「売り切れ」と「受付時間外」を見分ける
export async function buyLot(
  client: SupabaseClient,
  lot: BuyTarget,
  buyer: string,
  now: Date,
  region: Region,
): Promise<BuyResult> {
  const price = currentPrice(lot, now);
  try {
    const { data, error } = await client
      .from("lots")
      .update({
        buyer,
        buyer_region: region,
        sold_price: price,
        sold_at: now.toISOString(),
      })
      .eq("id", lot.id)
      .is("sold_at", null)
      .select("id");
    if (error) {
      console.error("lots の購入（update）に失敗", error);
      return {
        status: "error",
        error: "購入できませんでした。もう一度試してください",
      };
    }
    if (data && data.length > 0) return { status: "bought", price };

    const { data: row, error: readError } = await client
      .from("lots")
      .select("sold_at")
      .eq("id", lot.id)
      .maybeSingle();
    if (readError) {
      console.error("lots の購入後の読み直しに失敗", readError);
      return {
        status: "error",
        error: "購入できませんでした。一覧を更新して確かめてください",
      };
    }
    return row?.sold_at ? { status: "sold_out" } : { status: "closed" };
  } catch (e) {
    console.error("lots の購入で通信に失敗", e);
    // 更新が通ったのに応答だけ失われた場合がある。再度押す前に一覧で確かめてもらう
    return {
      status: "error",
      error:
        "通信に失敗しました。購入できたかどうか、一覧を更新して確かめてください",
    };
  }
}

export type FetchLotResult = { lot: FishInfo | null; error?: string };

// 消費者ページに要る列だけ読む（buyer・sold_price などは取らない）
export const FISH_COLUMNS =
  "id, seller, species, method, origin, landed_at, description, photo_url";

// QR から開いた 1 件。見つからないときは lot: null（error は通信・取得の失敗だけ）
export async function fetchLot(
  client: SupabaseClient,
  id: string,
): Promise<FetchLotResult> {
  try {
    const { data, error } = await client
      .from("lots")
      .select(FISH_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("lots の 1 件取得に失敗", error);
      return {
        lot: null,
        error: "読み込めませんでした。もう一度試してください",
      };
    }
    return { lot: (data as FishInfo | null) ?? null };
  } catch (e) {
    console.error("lots の 1 件取得で通信に失敗", e);
    return {
      lot: null,
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

// 「食べたい」を押した魚に出す列（#48）。魚の情報に、売れ先（buyer・buyer_region）と売れた時刻だけを足す。
// 値段の列は選ばない。FISH_COLUMNS（対話の材料の取得に使う。購入者を含めない）は変えない
export const WANTED_COLUMNS = `${FISH_COLUMNS}, buyer, buyer_region, sold_at`;

export type FetchWantedResult = { lots: WantedFish[]; error?: string };

// この端末で「食べたい」を押した魚（id は端末の localStorage の記録）。新しい順に LOTS_LIMIT 件まで。
// id が空なら通信しない。id は新しい（末尾の）LOTS_LIMIT 件に絞る（URL が長くなりすぎない）
export async function fetchWantedFish(
  client: SupabaseClient,
  ids: string[],
): Promise<FetchWantedResult> {
  if (ids.length === 0) return { lots: [] };
  try {
    const { data, error } = await client
      .from("lots")
      .select(WANTED_COLUMNS)
      .in("id", ids.slice(-LOTS_LIMIT))
      .order("created_at", { ascending: false })
      .limit(LOTS_LIMIT);
    if (error) {
      console.error("lots の一覧（食べたい済み）の取得に失敗", error);
      return {
        lots: [],
        error: "一覧を読み込めませんでした。もう一度試してください",
      };
    }
    return { lots: (data ?? []) as unknown as WantedFish[] };
  } catch (e) {
    console.error("lots の一覧（食べたい済み）の取得で通信に失敗", e);
    return {
      lots: [],
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

export type WantResult =
  | { status: "added" }
  | { status: "already" } // 同じ端末が同じ魚にすでに押している（一意制約）
  | { status: "error"; error: string };

// 「食べたい」の記録。戻り値を要求しない insert（.select() を付けない）
export async function addWant(
  client: SupabaseClient,
  lotId: string,
  deviceId: string,
): Promise<WantResult> {
  try {
    const { error } = await client
      .from("wants")
      .insert({ lot_id: lotId, device_id: deviceId });
    if (!error) return { status: "added" };
    if (error.code === "23505") return { status: "already" };
    console.error("wants の insert に失敗", error);
    return {
      status: "error",
      error: "記録できませんでした。もう一度試してください",
    };
  } catch (e) {
    console.error("wants の insert で通信に失敗", e);
    return {
      status: "error",
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}
