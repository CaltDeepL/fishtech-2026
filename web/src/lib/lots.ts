import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LOTS_LIMIT,
  currentPrice,
  portionPrice,
  type FishCard,
  type FishInfo,
  type FishOffer,
  type Lot,
  type WantedFish,
} from "./auction.ts";
import type { LotInsert } from "./lot.ts";
import { PHOTO_BUCKET, photoPath } from "./photo.ts";
import type { Region } from "./shipping.ts";
import { tallyReasons, type WantReason } from "./wantReason.ts";

// registered：error があっても、競り（lots の行）は登録できている（小分けの行だけ作れなかった。#66）。画面は一覧を取り直す
export type SaveResult = { error?: string; registered?: boolean };
export type FetchResult = { lots: Lot[]; error?: string };

// 定義は auction.ts（画面の部品が、lots.ts をモックしたテストでも読めるようにするため）
export { LOTS_LIMIT };

const PORTIONS_FAILED =
  "競りは登録できましたが、売れ残りの小分けを登録できませんでした。売れ残ったときに消費者へ回すには、あらためて出品してください";

// 出品は 2 段（ADR 0006）：lots を作って id を受け取り、続けて小分けの行（番号 1〜portions）を 1 回で作る。購入列は送らない。
// 小分けの行の作成に失敗したら、1 回だけ試し直す。それでも失敗なら、競りは登録できたことと、小分けが無いことを知らせる
// （小分けの行を持たないロットは、売れ残っても消費者に買えない）
export async function insertLot(
  client: SupabaseClient,
  row: LotInsert,
): Promise<SaveResult> {
  let lotId: string;
  try {
    const { data, error } = await client
      .from("lots")
      .insert(row)
      .select("id")
      .single();
    if (error || !data) {
      // 制約名などの内部情報は画面に出さず、詳細は console に残す
      console.error("lots の insert に失敗", error);
      return {
        error: "出品できませんでした。入力を確かめてもう一度試してください",
      };
    }
    lotId = (data as { id: string }).id;
  } catch (e) {
    console.error("lots の insert で通信に失敗", e);
    return {
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }

  const rows = Array.from({ length: row.portions }, (_, i) => ({
    lot_id: lotId,
    no: i + 1,
  }));
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { error } = await client.from("lot_portions").insert(rows);
      if (!error) return {};
      console.error(`lot_portions の insert に失敗（${attempt} 回目）`, error);
    } catch (e) {
      console.error(`lot_portions の insert で通信に失敗（${attempt} 回目）`, e);
    }
  }
  return { error: PORTIONS_FAILED, registered: true };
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

// wants(reason) は PostgREST の埋め込み。「食べたい」の行ごとに { reason } が返る（件数と理由別の内訳は tallyReasons で数える）
type LotRow = Omit<Lot, "wants_count" | "wants_by_reason"> & {
  wants?: { reason: string | null }[];
};

// 新しい順に LOTS_LIMIT 件。値段や状態は持たず、画面側で now から計算する。
// 「食べたい」の件数と理由ごとの内訳（#50）も同じ取得で数える（#11 のリアルタイム表示は、この取得を取り直す）
export async function fetchLots(client: SupabaseClient): Promise<FetchResult> {
  try {
    const { data, error } = await client
      .from("lots")
      .select("*, wants(reason), lot_portions(id, no, sold_at)")
      .order("created_at", { ascending: false })
      .limit(LOTS_LIMIT);
    if (error) {
      console.error("lots の取得に失敗", error);
      return {
        lots: [],
        error: "一覧を読み込めませんでした。もう一度試してください",
      };
    }
    const lots = ((data ?? []) as LotRow[]).map(({ wants, ...lot }): Lot => {
      const { total, byReason } = tallyReasons(wants ?? []);
      return { ...lot, wants_count: total, wants_by_reason: byReason };
    });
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
// 「いま買える」の印（#49）に、開始時刻・長さ・売れたかどうか（sold_at）も足す。値段・購入者の列は選ばない。
// 対話（API）の材料は fetchFishList のまま
export async function fetchFishCards(
  client: SupabaseClient,
): Promise<FetchFishCardsResult> {
  try {
    const { data, error } = await client
      .from("lots")
      .select(`${FISH_CARD_COLUMNS}, wants(count)`)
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
  // price は 1 つあたりの値段。count は実際に買えた個数（業者の購入は 1。まとめ買いで一部が先に売れていれば、頼んだ数より少ない）
  | { status: "bought"; price: number; count: number }
  | { status: "sold_out" } // 先に誰かが買った
  | { status: "closed" } // 売れていないのに更新できなかった（受付時間外。画面と DB の時計のずれなど）
  | { status: "error"; error: string };

type BuyTarget = Pick<
  Lot,
  "id" | "start_price" | "floor_price" | "starts_at" | "decline_sec"
>;

// 購入の更新に書く列。業者（lots）も消費者（lot_portions）も、buyer・buyer_region・sold_price・sold_at
type BuyPatch = {
  buyer: string;
  buyer_region: Region;
  sold_price: number;
  sold_at: string;
};

// 「売れていない行だけを更新する」1 回の更新で買い、結果を見分ける（先着は DB が守る：RLS の lots_buy・lot_portions_buy）。
// 行は複数でもよい（消費者のまとめ買い。ADR 0007）。1 文の更新なので、売れていない行だけがまとめて売れ、先に売れていた行は飛ばされる。
// 更新が 0 行のときだけ sold_at を読み直し、「売り切れ」と「受付時間外」を見分ける。
// 業者の購入（buyLot。lots の行）と消費者の購入（buyPortion。lot_portions の行）が共有する
async function settleBuy(
  client: SupabaseClient,
  table: "lots" | "lot_portions",
  rowIds: string[],
  patch: BuyPatch,
): Promise<BuyResult> {
  try {
    const { data, error } = await client
      .from(table)
      .update(patch)
      .in("id", rowIds)
      .is("sold_at", null)
      .select("id, sold_price");
    if (error) {
      console.error(`${table} の購入（update）に失敗`, error);
      return {
        status: "error",
        error: "購入できませんでした。もう一度試してください",
      };
    }
    // 値段は DB が記録した値を返す（業者の購入は DB の now() で決め直される。0018・ADR 0009）。
    // 返らなければ送った値（小分けは DB が送った値と同じかを照合するので、どちらでも同じ）
    if (data && data.length > 0)
      return {
        status: "bought",
        price: data[0].sold_price ?? patch.sold_price,
        count: data.length,
      };

    const { data: rows, error: readError } = await client
      .from(table)
      .select("sold_at")
      .in("id", rowIds);
    if (readError) {
      console.error(`${table} の購入後の読み直しに失敗`, readError);
      return {
        status: "error",
        error: "購入できませんでした。一覧を更新して確かめてください",
      };
    }
    // 全部売れていれば「売り切れ」。売れていない行があるのに更新できなかったなら、受付時間外など
    const allSold = !!rows && rows.length > 0 && rows.every((r) => r.sold_at);
    return allSold ? { status: "sold_out" } : { status: "closed" };
  } catch (e) {
    console.error(`${table} の購入で通信に失敗`, e);
    // 更新が通ったのに応答だけ失われた場合がある。再度押す前に一覧で確かめてもらう
    return {
      status: "error",
      error:
        "通信に失敗しました。購入できたかどうか、一覧を更新して確かめてください",
    };
  }
}

// 業者の購入（競り中）。届け先の地域（region）も一緒に記録する（#48）。
// 値段と時刻は押した瞬間（now）の currentPrice を送るが、DB のトリガー（0018）が DB の now() で計算し直して上書きする。
// 届くまでの分だけ下がるので、記録される値段は送った値段以下になる。画面には DB が記録した値段を出す。buyer_kind は送らない（列の既定 business のまま。消費者の購入は buyPortion）
export function buyLot(
  client: SupabaseClient,
  lot: BuyTarget,
  buyer: string,
  now: Date,
  region: Region,
): Promise<BuyResult> {
  return settleBuy(client, "lots", [lot.id], {
    buyer,
    buyer_region: region,
    sold_price: currentPrice(lot, now),
    sold_at: now.toISOString(),
  });
}

// 消費者の購入（競りが終わって売れ残ったロットの小分けを、終了後 30 分のあいだ。#49、#66、まとめ買いは ADR 0007）。
// portionIds は買いたい小分けの行（1 つ以上）。まとめて 1 回の更新で買い、先に売れていた行は飛ばされる（買えた数は count）。
// 値段は 1 つあたり ceil(下限価格 ÷ 分ける数)（portionPrice）。DB の lot_portions_buy が、時間帯・親ロットが売れていないこと・値段を now() で検査する
export function buyPortion(
  client: SupabaseClient,
  lot: Pick<Lot, "floor_price" | "portions">,
  portionIds: string[],
  buyer: string,
  now: Date,
  region: Region,
): Promise<BuyResult> {
  if (portionIds.length === 0) {
    return Promise.resolve({
      status: "error",
      error: "買う個数を選んでください",
    });
  }
  return settleBuy(client, "lot_portions", portionIds, {
    buyer,
    buyer_region: region,
    sold_price: portionPrice(lot.floor_price, lot.portions),
    sold_at: now.toISOString(),
  });
}

export type FetchLotResult = { lot: FishOffer | null; error?: string };

// 消費者ページに要る列だけ読む（buyer・sold_price などは取らない）
export const FISH_COLUMNS =
  "id, seller, species, method, origin, landed_at, description, photo_url";

// 出品者のプロフィール（#51）の列。魚のページと一覧にだけ足す。
// FISH_COLUMNS（対話の材料の取得に使う）には足さない
export const SELLER_PROFILE_COLUMNS =
  "seller_boat, seller_method, seller_note, seller_face_url";

// 小分けの数と、小分けの行（#66）。lots との関係（lot_portions.lot_id）で埋め込む。買い手と値段は読まない。
// 画面は、この行の売れた数で「残り n / m」と「全部売れた」を決める
export const PORTION_COLUMNS = "portions, lot_portions(id, no, sold_at)";

// 消費者の魚のページ（#49）の列。魚の情報に、売れ残りを買うのに要る列を足す。
// 買い手（buyer）と売れた値段（sold_price）は取らない。floor_price を取るが、画面は consumerOffer が "open" のときしか出さない
export const FISH_OFFER_COLUMNS = `${FISH_COLUMNS}, ${SELLER_PROFILE_COLUMNS}, starts_at, duration_sec, floor_price, sold_at, amount_kg, shipping_payer, brand, ${PORTION_COLUMNS}`;

// 消費者の一覧（#49）の列。魚の情報に出品時刻と、「いま買える」の判定に要る列を足す（値段は含めない）
export const FISH_CARD_COLUMNS = `${FISH_COLUMNS}, ${SELLER_PROFILE_COLUMNS}, created_at, starts_at, duration_sec, sold_at, brand, amount_kg, ${PORTION_COLUMNS}`;

// QR から開いた 1 件。見つからないときは lot: null（error は通信・取得の失敗だけ）
export async function fetchLot(
  client: SupabaseClient,
  id: string,
): Promise<FetchLotResult> {
  try {
    const { data, error } = await client
      .from("lots")
      .select(`${FISH_OFFER_COLUMNS}, wants(count)`) // 件数は「人気」のバッジ（#52）に使う
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("lots の 1 件取得に失敗", error);
      return {
        lot: null,
        error: "読み込めませんでした。もう一度試してください",
      };
    }
    if (!data) return { lot: null };
    type Row = Omit<FishOffer, "wants_count"> & { wants?: { count: number }[] };
    const { wants, ...offer } = data as unknown as Row;
    return { lot: { ...offer, wants_count: wants?.[0]?.count ?? 0 } };
  } catch (e) {
    console.error("lots の 1 件取得で通信に失敗", e);
    return {
      lot: null,
      error: "通信に失敗しました。電波の良い所でもう一度試してください",
    };
  }
}

// 「食べたい」を押した魚に出す列（#48）。魚の情報に、売れ先（buyer・buyer_region）と売れた時刻だけを足す。
// starts_at・duration_sec（#49）は、売れ残りを買える残り時間を出すため。小分けの行（#66）は、全部売れたかを見るため
// （消費者の買い手の名前・地域は読まない）。値段の列は選ばない。
// FISH_COLUMNS（対話の材料の取得に使う。購入者を含めない）は変えない
export const WANTED_COLUMNS = `${FISH_COLUMNS}, buyer, buyer_region, sold_at, starts_at, duration_sec, ${PORTION_COLUMNS}`;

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

// 「食べたい」の記録。戻り値を要求しない insert（.select() を付けない）。
// reason（#50）は選んだときだけ送る。送らなければ理由なし（NULL）
export async function addWant(
  client: SupabaseClient,
  lotId: string,
  deviceId: string,
  reason?: WantReason,
): Promise<WantResult> {
  try {
    const { error } = await client.from("wants").insert({
      lot_id: lotId,
      device_id: deviceId,
      ...(reason && { reason }),
    });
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
