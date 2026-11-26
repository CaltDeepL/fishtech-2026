import { describe, expect, it } from "vitest";
import { normalizeSpecies, speciesAliases } from "./species";

describe("normalizeSpecies", () => {
  it("全角・半角・前後と途中の空白のゆれをそろえる", () => {
    expect(normalizeSpecies("  ノドグロ ")).toBe("ノドグロ");
    expect(normalizeSpecies("ノ ド グ ロ")).toBe("ノドグロ");
    expect(normalizeSpecies("ﾉﾄﾞｸﾞﾛ")).toBe("ノドグロ"); // 半角カナ
    expect(normalizeSpecies("ノドグロ　")).toBe("ノドグロ"); // 全角空白
  });

  it("ひらがなはカタカナにそろえる", () => {
    expect(normalizeSpecies("のどぐろ")).toBe("ノドグロ");
    expect(normalizeSpecies("あかむつ")).toBe(normalizeSpecies("アカムツ"));
  });

  it("漢字や長音は変えない", () => {
    expect(normalizeSpecies("鰤")).toBe("鰤");
    expect(normalizeSpecies("ブリ")).toBe("ブリ");
    expect(normalizeSpecies("ヒラメ")).toBe("ヒラメ");
  });

  it("空欄は空文字になる", () => {
    expect(normalizeSpecies("")).toBe("");
    expect(normalizeSpecies("   ")).toBe("");
  });
});

describe("speciesAliases", () => {
  it("「A(B)」は A と B の両方を別名にする", () => {
    expect(speciesAliases("ノドグロ(アカムツ)")).toEqual(["ノドグロ", "アカムツ"]);
  });

  it("全角の括弧でも分ける", () => {
    expect(speciesAliases("加能ガニ（ズワイガニ雄）")).toEqual([
      "加能ガニ",
      "ズワイガニ雄",
    ]);
  });

  it("括弧が無ければそのまま 1 つ", () => {
    expect(speciesAliases("マダイ")).toEqual(["マダイ"]);
  });
});
