// 「食べたい」に付ける理由のスタンプ（#50）。保存値は英字コード（wants.reason の check 制約と同じ。
// supabase/migrations/0011_want_reason.sql）。表示名はここだけで持つ。NULL = 理由なし

export const WANT_REASONS = [
  { code: "sashimi", label: "刺身" },
  { code: "grill", label: "焼き" },
  { code: "simmer", label: "煮付け" },
  { code: "fry", label: "揚げ" },
  { code: "other", label: "そのほか" },
] as const;

export type WantReason = (typeof WANT_REASONS)[number]["code"];

// ロットごとの内訳。0 件の理由は持たない
export type ReasonCounts = Partial<Record<WantReason, number>>;

const CODES: readonly string[] = WANT_REASONS.map((r) => r.code);

export function isWantReason(value: unknown): value is WantReason {
  return typeof value === "string" && CODES.includes(value);
}

// 1 ロットの wants の行（reason だけ）から、総数（端末数）と理由ごとの内訳を数える。
// 理由なし（NULL）と、決まった値以外は内訳に出さず、総数にだけ数える
export function tallyReasons(rows: { reason?: string | null }[]): {
  total: number;
  byReason: ReasonCounts;
} {
  const byReason: ReasonCounts = {};
  for (const { reason } of rows) {
    if (isWantReason(reason)) byReason[reason] = (byReason[reason] ?? 0) + 1;
  }
  return { total: rows.length, byReason };
}

// 「刺身 5・焼き 2」。並びは WANT_REASONS の順、0 件は出さない。内訳が空なら空文字
export function reasonSummary(byReason: ReasonCounts): string {
  return WANT_REASONS.flatMap(({ code, label }) => {
    const n = byReason[code] ?? 0;
    return n > 0 ? [`${label} ${n}`] : [];
  }).join("・");
}
