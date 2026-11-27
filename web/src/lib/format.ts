const pad = (n: number) => String(n).padStart(2, "0");

export const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
export const kg = (n: number) =>
  `${n.toLocaleString("ja-JP", { maximumFractionDigits: 1 })} kg`;

// 小分け 1 つの量など、1 kg に満たない量を g で出す（#66）。例：0.625 → "625g"、2.5 → "2,500g"
export const grams = (kgValue: number) =>
  `${Math.round(kgValue * 1000).toLocaleString("ja-JP")}g`;

// 100g あたりの目安（円）。量が 0 以下・数でないときは出せないので null。円未満は四捨五入（#65）
export const pricePer100g = (price: number, amountKg: number): number | null =>
  Number.isFinite(amountKg) && amountKg > 0
    ? Math.round(price / (amountKg * 10))
    : null;

// 例：11/15 05:30（ローカル時刻）
export const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
