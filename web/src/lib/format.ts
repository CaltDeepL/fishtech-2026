const pad = (n: number) => String(n).padStart(2, "0");

export const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
export const kg = (n: number) =>
  `${n.toLocaleString("ja-JP", { maximumFractionDigits: 1 })} kg`;

// 例：11/15 05:30（ローカル時刻）
export const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
