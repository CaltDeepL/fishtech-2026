// 魚種の表記ゆれをそろえる。出品の魚種は自由入力なので、需要・供給・水揚げ単価の突き合わせは
// すべてこの正規形どうしで行う（lots.species 同士も、prices.json のキーとも）。
//
// そろえること: 全角/半角（NFKC）、空白、ひらがな→カタカナ。
// そろえないこと: 漢字とカタカナ（鰤↔ブリ）、出世魚のまとめ。必要になったら別名辞書を足す

const HIRAGANA_START = 0x3041; // ぁ
const HIRAGANA_END = 0x3096; // ゖ
const KANA_OFFSET = 0x60; // ひらがな → カタカナ

export function normalizeSpecies(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .replace(/[ぁ-ゖ]/g, (c) => {
      const code = c.charCodeAt(0);
      return code >= HIRAGANA_START && code <= HIRAGANA_END
        ? String.fromCharCode(code + KANA_OFFSET)
        : c;
    });
}

// prices.json のキー「A(B)」を、A と B の正規形にする（括弧が無ければ 1 つ）
export function speciesAliases(key: string): string[] {
  const m = normalizeSpecies(key).match(/^(.+?)\((.+)\)$/);
  return m ? [m[1], m[2]] : [normalizeSpecies(key)];
}
