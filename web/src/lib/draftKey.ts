// 事前生成の下書き（src/data/description-drafts.json）を引くキー。魚種｜締め方｜産地
// 全角・半角や前後の空白の違いで外れないよう、NFKC に直して空白を除く
export function draftKey(species: string, method: string, origin: string): string {
  return [species, method, origin]
    .map((s) => s.normalize("NFKC").trim())
    .join("|");
}
