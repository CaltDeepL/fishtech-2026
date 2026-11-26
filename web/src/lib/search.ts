import {
  currentPrice,
  lotStatus,
  type FishCard,
  type FishInfo,
  type Lot,
} from "./auction.ts";
import { normalizeSpecies } from "./species.ts";

export type { FishCard };

// 出品一覧の検索と並べ替え。読み込み済みの一覧（直近 LOTS_LIMIT 件）を画面の中で絞る。DB には問い合わせない

// 全角/半角・空白・ひらがな/カタカナの違いをそろえ、英字は小文字にする
const fold = (s: string) => normalizeSpecies(s).toLowerCase();

// 検索に使う項目：魚種・産地・締め方・出品者・説明文
type Searchable = Pick<
  FishInfo,
  "species" | "origin" | "method" | "seller" | "description"
>;

// 空白で区切った言葉を、すべて含むものだけ通す。空の検索はすべて通す。
// 項目ごとにそろえてから「|」でつなぎ、項目をまたいだ一致（「輪島」+「神経」→「島神」など）を防ぐ
export function matchesQuery(item: Searchable, query: string): boolean {
  const words = query
    .normalize("NFKC")
    .split(/\s+/)
    .map(fold)
    .filter((w) => w !== "");
  if (words.length === 0) return true;
  const haystack = [
    item.species,
    item.origin,
    item.method,
    item.seller,
    item.description ?? "",
  ]
    .map(fold)
    .join("|");
  return words.every((w) => haystack.includes(w));
}

// 業者版の standard は今までの並び（競り中は終わりが近い順、待機中は始まりが近い順、終了は終わった新しい順。groupLots）
export type LotSort = "standard" | "popular" | "cheap" | "expensive";
export type FishSort = "new" | "popular"; // 消費者版は値段で並べない（値段を出さない。ADR 0001）

export const LOT_SORTS: { key: LotSort; label: string }[] = [
  { key: "standard", label: "標準" },
  { key: "popular", label: "人気順（食べたい）" },
  { key: "cheap", label: "値段の安い順" },
  { key: "expensive", label: "値段の高い順" },
];
export const FISH_SORTS: { key: FishSort; label: string }[] = [
  { key: "new", label: "新しい順" },
  { key: "popular", label: "人気順（食べたい）" },
];

// カードに出している値段と同じ（売約済みは売れた値段、ほかは今の値段）
export function shownPrice(lot: Lot, now: Date): number {
  return lotStatus(lot, now) === "sold" && lot.sold_price !== null
    ? lot.sold_price
    : currentPrice(lot, now);
}

const byNewest = (a: { created_at?: string }, b: { created_at?: string }) =>
  (b.created_at ?? "").localeCompare(a.created_at ?? "");

// groupLots で分けたタブの中身を並べ替える。元の配列は変えない。
// 同じ値どうしは元の並び（標準の順）のまま（Array.prototype.sort は安定）
export function sortLots(lots: Lot[], sort: LotSort, now: Date): Lot[] {
  const copy = [...lots];
  switch (sort) {
    case "standard":
      return copy;
    case "popular":
      return copy.sort((a, b) => b.wants_count - a.wants_count);
    case "cheap":
      return copy.sort((a, b) => shownPrice(a, now) - shownPrice(b, now));
    case "expensive":
      return copy.sort((a, b) => shownPrice(b, now) - shownPrice(a, now));
  }
}

export function sortFish(fish: FishCard[], sort: FishSort): FishCard[] {
  const copy = [...fish];
  return sort === "popular"
    ? copy.sort((a, b) => b.wants_count - a.wants_count || byNewest(a, b))
    : copy.sort(byNewest);
}
