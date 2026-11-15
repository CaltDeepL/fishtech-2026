import { useEffect, useState } from "react";

// 一定間隔で現在時刻を返す。画面全体で 1 回だけ呼び、時刻は props で配る
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
