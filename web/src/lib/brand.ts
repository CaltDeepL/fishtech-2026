// ブランド（#62）。出品者が出品フォームで選ぶ、石川県「百万石の極み」の水産物 6 品目。
// code は DB の lots.brand に入る値（supabase/migrations/0014_brand.sql の check 制約と同じ。brand.test.ts が突き合わせる）。
// 許可リストの元は docs/brand-badge-allowlist.md の候補 A。真偽は確かめない（出品者の申告）。
// 「百万石の極み」のロゴは、認定を受けた団体か県知事の許可を受けた人だけが使える（ロゴマーク使用取扱要領）ので使わず、文字のバッジにする
export const BRANDS = [
  { code: "kano_gani", label: "加能ガニ", season: "11/6〜3/20" },
  { code: "kobako_gani", label: "香箱ガニ", season: "11/6〜12/29" },
  { code: "noto_kanburi", label: "天然能登寒ぶり", season: "11 月〜2 月末" },
  { code: "noto_torigai", label: "能登とり貝", season: "5 月上旬〜6 月下旬" },
  { code: "wajima_awabi", label: "輪島海女採りあわび", season: "7〜9 月" },
  { code: "wajima_sazae", label: "輪島海女採りさざえ", season: "7〜9 月" },
] as const;

export type BrandCode = (typeof BRANDS)[number]["code"];

// 出典。全品目が同じ、県の「百万石の極み」のページ
export const BRAND_SOURCE = {
  label: "石川県「百万石の極み」",
  url: "https://www.pref.ishikawa.lg.jp/nousei/brand/hyakumngokunokiwami.html",
} as const;

export function isBrand(v: unknown): v is BrandCode {
  return BRANDS.some((b) => b.code === v);
}
