// 水揚げからの経過時間を「水揚げから 5 時間」の形にする（#52）。
// 1 分未満・水揚げが未来（端末の時計ずれ）は「水揚げ直後」。時間・日は切り捨て。
// 日時として読めない値は空文字（呼び出し側は何も出さない）
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export function formatElapsed(landedAtIso: string, now: Date): string {
  const landed = new Date(landedAtIso).getTime();
  if (Number.isNaN(landed)) return "";
  const diff = now.getTime() - landed;
  if (diff < MIN) return "水揚げ直後";
  if (diff < HOUR) return `水揚げから ${Math.floor(diff / MIN)} 分`;
  if (diff < DAY) return `水揚げから ${Math.floor(diff / HOUR)} 時間`;
  return `水揚げから ${Math.floor(diff / DAY)} 日`;
}
