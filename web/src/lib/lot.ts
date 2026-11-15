export const METHODS = [
  "活け締め",
  "神経締め",
  "氷締め",
  "野締め",
  "その他",
] as const;
export const DURATIONS_MIN = [5, 10, 15, 30] as const;

export type LotFormValues = {
  species: string;
  amountKg: string;
  method: string;
  origin: string;
  landedAt: string; // <input type="datetime-local"> の値（YYYY-MM-DDTHH:mm、ローカル時刻）
  startPrice: string;
  floorPrice: string;
  durationMin: string;
};

export type LotFormErrors = Partial<Record<keyof LotFormValues, string>>;

// lots に insert できる列だけ（購入列 buyer / sold_* は含めない。0001_init.sql の grant と一致）
export type LotInsert = {
  species: string;
  amount_kg: number;
  method: string;
  origin: string;
  landed_at: string;
  start_price: number;
  floor_price: number;
  starts_at: string;
  duration_sec: number;
};

const INT_MAX = 2_147_483_647; // Postgres の integer の上限

const pad = (n: number) => String(n).padStart(2, "0");

export function toDatetimeLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function initialValues(now: Date): LotFormValues {
  return {
    species: "",
    amountKg: "",
    method: METHODS[0],
    origin: "石川県",
    landedAt: toDatetimeLocal(now),
    startPrice: "",
    floorPrice: "",
    durationMin: "10",
  };
}

function parsePrice(s: string): number | null {
  if (!/^\d+$/.test(s.trim())) return null;
  const n = Number(s);
  return n > 0 && n <= INT_MAX ? n : null;
}

export function validateLotForm(v: LotFormValues, now: Date): LotFormErrors {
  const errors: LotFormErrors = {};

  if (v.species.trim() === "") errors.species = "魚種を入れてください";

  // 価格と同じく Number() 任せにしない（"0x10" や "1e3" を通さない）
  if (!/^\d+(\.\d+)?$/.test(v.amountKg.trim()) || Number(v.amountKg) <= 0) {
    errors.amountKg = "量は 0 より大きい数で入れてください";
  }

  if (!(METHODS as readonly string[]).includes(v.method)) {
    errors.method = "締め方を選んでください";
  }

  if (v.origin.trim() === "") errors.origin = "産地を入れてください";

  const landed = new Date(v.landedAt);
  if (v.landedAt === "" || Number.isNaN(landed.getTime())) {
    errors.landedAt = "水揚げ時刻を入れてください";
  } else if (landed.getTime() > now.getTime()) {
    errors.landedAt = "未来の時刻は選べません";
  }

  const start = parsePrice(v.startPrice);
  const floor = parsePrice(v.floorPrice);
  if (start === null)
    errors.startPrice = "開始価格は 1 円以上の整数で入れてください";
  if (floor === null)
    errors.floorPrice = "下限価格は 1 円以上の整数で入れてください";
  if (start !== null && floor !== null && floor > start) {
    errors.floorPrice = "下限価格は開始価格以下にしてください";
  }

  if (!(DURATIONS_MIN as readonly number[]).includes(Number(v.durationMin))) {
    errors.durationMin = "長さを選んでください";
  }

  return errors;
}

// validateLotForm が通った入力だけを渡す。starts_at は出品した瞬間（now）
export function toLotInsert(v: LotFormValues, now: Date): LotInsert {
  return {
    species: v.species.trim(),
    amount_kg: Number(v.amountKg),
    method: v.method,
    origin: v.origin.trim(),
    landed_at: new Date(v.landedAt).toISOString(),
    start_price: Number(v.startPrice),
    floor_price: Number(v.floorPrice),
    starts_at: now.toISOString(),
    duration_sec: Number(v.durationMin) * 60,
  };
}
