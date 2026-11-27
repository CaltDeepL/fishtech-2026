import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import {
  initialValues,
  toDatetimeLocal,
  toLotInsert,
  validateLotForm,
  type LotFormValues,
  SELLER_MAX_LENGTH,
  DESCRIPTION_MAX_LENGTH,
  SELLER_BOAT_MAX_LENGTH,
  SELLER_METHOD_MAX_LENGTH,
  SELLER_NOTE_MAX_LENGTH,
  charCount,
  EMPTY_PROFILE,
  validateSellerProfile,
  PORTIONS_MAX,
  PORTIONS_MIN,
  parsePortions,
} from "./lot";

const NOW = new Date(2026, 10, 15, 12, 0, 0); // ローカル時刻 2026-11-15 12:00

const valid: LotFormValues = {
  seller: " 山田水産 ",
  species: " ノドグロ ",
  amountKg: "2.5",
  method: "神経締め",
  origin: "石川県",
  landedAt: "2026-11-15T05:30",
  startPrice: "5000",
  floorPrice: "3000",
  durationMin: "15",
  declineMin: "10",
  startInMin: "0",
  description: "",
  shippingPayer: "seller",
  portions: "1",
  sellerBoat: "",
  sellerMethod: "",
  sellerNote: "",
  sellerFaceUrl: "",
  brand: "",
};

test("出品者は必須で、前後の空白を除いて 30 文字まで", () => {
  expect(validateLotForm({ ...valid, seller: "  " }, NOW).seller).toBeTruthy();
  expect(
    validateLotForm(
      { ...valid, seller: "あ".repeat(SELLER_MAX_LENGTH + 1) },
      NOW,
    ).seller,
  ).toBeTruthy();
  expect(
    validateLotForm({ ...valid, seller: "あ".repeat(SELLER_MAX_LENGTH) }, NOW)
      .seller,
  ).toBeUndefined();
});

test("初期値の出品者は、渡した前回の値（無ければ空）", () => {
  expect(initialValues(NOW).seller).toBe("");
  expect(initialValues(NOW, "山田水産").seller).toBe("山田水産");
});

test("初期値は産地が石川県、水揚げ時刻が現在、長さが 10 分、下がり切るまでが 5 分、開始が今すぐ", () => {
  const v = initialValues(NOW);
  expect(v.origin).toBe("石川県");
  expect(v.landedAt).toBe("2026-11-15T12:00");
  expect(v.durationMin).toBe("10");
  expect(v.declineMin).toBe("5");
  expect(v.startInMin).toBe("0");
  expect(toDatetimeLocal(NOW)).toBe("2026-11-15T12:00");
});

test("下がり切るまでが長さより長いと弾く（DB の lots_decline_within_duration と同じ）", () => {
  const errors = validateLotForm(
    { ...valid, durationMin: "5", declineMin: "10" },
    NOW,
  );
  expect(errors.declineMin).toBe(
    "下がり切るまでの時間は長さ以内にしてください",
  );
});

test("下がり切るまでが長さと同じなら通る", () => {
  expect(
    validateLotForm({ ...valid, durationMin: "10", declineMin: "10" }, NOW),
  ).toEqual({});
});

test("選択肢にない開始・下がり切るまでを弾く", () => {
  const errors = validateLotForm(
    { ...valid, declineMin: "7", startInMin: "3" },
    NOW,
  );
  expect(errors.declineMin).toBeTruthy();
  expect(errors.startInMin).toBeTruthy();
});

test("正しい入力はエラーなし", () => {
  expect(validateLotForm(valid, NOW)).toEqual({});
});

test("初期値のまま魚種・量・価格だけ入れれば通る（スマホで手早く入れる前提）", () => {
  const v = {
    ...initialValues(NOW),
    seller: "山田水産",
    species: "アジ",
    amountKg: "1",
    startPrice: "800",
    floorPrice: "500",
  };
  expect(validateLotForm(v, NOW)).toEqual({});
});

test("必須の空を弾く", () => {
  const errors = validateLotForm(
    { ...valid, species: " ", origin: "", landedAt: "" },
    NOW,
  );
  expect(Object.keys(errors).sort()).toEqual(["landedAt", "origin", "species"]);
});

test.each(["", "0", "0.0", "-1", "abc", "0x10", "1e3", "1.", ".5", "Infinity"])(
  "量が %j は弾く",
  (amountKg) => {
    expect(validateLotForm({ ...valid, amountKg }, NOW).amountKg).toBeTruthy();
  },
);

test.each(["1", "2.5", "0.1", " 3 "])("量が %j は通る", (amountKg) => {
  expect(validateLotForm({ ...valid, amountKg }, NOW).amountKg).toBeUndefined();
});

test.each(["", "0", "-5", "12.5", "1e3", "abc"])(
  "価格が %j は弾く",
  (price) => {
    const errors = validateLotForm(
      { ...valid, startPrice: price, floorPrice: price },
      NOW,
    );
    expect(errors.startPrice).toBeTruthy();
    expect(errors.floorPrice).toBeTruthy();
  },
);

test("下限価格が開始価格より高いと弾く（DB の lots_floor_le_start と同じ）", () => {
  const errors = validateLotForm(
    { ...valid, startPrice: "3000", floorPrice: "5000" },
    NOW,
  );
  expect(errors.floorPrice).toBe("下限価格は開始価格以下にしてください");
});

test("下限価格と開始価格が同じなら通る", () => {
  expect(
    validateLotForm({ ...valid, startPrice: "3000", floorPrice: "3000" }, NOW),
  ).toEqual({});
});

test("水揚げ時刻が未来なら弾く", () => {
  expect(
    validateLotForm({ ...valid, landedAt: "2026-11-15T12:01" }, NOW).landedAt,
  ).toBeTruthy();
});

test("選択肢にない締め方・長さを弾く", () => {
  const errors = validateLotForm(
    { ...valid, method: "なんか", durationMin: "7" },
    NOW,
  );
  expect(errors.method).toBeTruthy();
  expect(errors.durationMin).toBeTruthy();
});

test("toLotInsert は insert 可能な列だけを返し、秒・ISO 時刻・数値に直す", () => {
  const row = toLotInsert(valid, NOW);
  expect(row).toEqual({
    seller: "山田水産",
    species: "ノドグロ",
    amount_kg: 2.5,
    method: "神経締め",
    origin: "石川県",
    landed_at: new Date(2026, 10, 15, 5, 30).toISOString(),
    start_price: 5000,
    floor_price: 3000,
    starts_at: NOW.toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    description: null,
    shipping_payer: "seller",
    portions: 1,
    photo_url: null,
    seller_boat: null,
    seller_method: null,
    seller_note: null,
    brand: null,
    seller_face_url: null,
  });
  expect(Object.keys(row)).not.toContain("buyer");
});

test("toLotInsert は渡された写真の URL を photo_url に入れる（無ければ null）", () => {
  const url =
    "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/22222222-2222-4222-8222-222222222222.jpg";
  expect(toLotInsert(valid, NOW, url).photo_url).toBe(url);
  expect(toLotInsert(valid, NOW, null).photo_url).toBeNull();
  expect(toLotInsert(valid, NOW).photo_url).toBeNull();
});

test("説明文は任意で、前後の空白を除いて 300 文字まで", () => {
  expect(validateLotForm({ ...valid, description: "" }, NOW).description).toBeUndefined();
  expect(
    validateLotForm(
      { ...valid, description: "あ".repeat(DESCRIPTION_MAX_LENGTH) },
      NOW,
    ).description,
  ).toBeUndefined();
  expect(
    validateLotForm(
      { ...valid, description: "あ".repeat(DESCRIPTION_MAX_LENGTH + 1) },
      NOW,
    ).description,
  ).toBeTruthy();
});

test("toLotInsert は説明文の前後の空白を除き、空なら null にする", () => {
  expect(
    toLotInsert({ ...valid, description: "  朝獲れの一本です。 " }, NOW)
      .description,
  ).toBe("朝獲れの一本です。");
  expect(toLotInsert({ ...valid, description: "   " }, NOW).description).toBeNull();
});

test("初期値の説明文は空", () => {
  expect(initialValues(NOW).description).toBe("");
});

test("開始を選ぶと starts_at がその分だけ後になる", () => {
  const row = toLotInsert({ ...valid, startInMin: "30" }, NOW);
  expect(row.starts_at).toBe(
    new Date(NOW.getTime() + 30 * 60_000).toISOString(),
  );
  expect(row.decline_sec).toBe(600);
});

test("送料の負担者は出品者か購入者。既定は出品者で、ほかの値は通さない", () => {
  expect(initialValues(NOW).shippingPayer).toBe("seller");
  expect(
    validateLotForm({ ...valid, shippingPayer: "buyer" }, NOW).shippingPayer,
  ).toBeUndefined();
  expect(
    validateLotForm({ ...valid, shippingPayer: "x" }, NOW).shippingPayer,
  ).toBeTruthy();
  expect(
    toLotInsert({ ...valid, shippingPayer: "buyer" }, NOW).shipping_payer,
  ).toBe("buyer");
  expect(toLotInsert(valid, NOW).shipping_payer).toBe("seller");
});

// ── 出品者のプロフィール（#51） ──────────────────────────────

const FACE =
  "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/33333333-3333-4333-8333-333333333333.jpg";

test("船名は任意で、前後の空白を除いて 30 文字まで", () => {
  const ok = (sellerBoat: string) =>
    validateLotForm({ ...valid, sellerBoat }, NOW).sellerBoat;
  expect(ok("")).toBeUndefined();
  expect(ok("  ")).toBeUndefined();
  expect(ok("あ".repeat(SELLER_BOAT_MAX_LENGTH))).toBeUndefined();
  expect(ok(` ${"あ".repeat(SELLER_BOAT_MAX_LENGTH)} `)).toBeUndefined();
  expect(ok("あ".repeat(SELLER_BOAT_MAX_LENGTH + 1))).toMatch(/30 文字以内/);
});

test("漁法のこだわりは任意で、100 文字まで", () => {
  const ok = (sellerMethod: string) =>
    validateLotForm({ ...valid, sellerMethod }, NOW).sellerMethod;
  expect(ok("")).toBeUndefined();
  expect(ok("あ".repeat(SELLER_METHOD_MAX_LENGTH))).toBeUndefined();
  expect(ok("あ".repeat(SELLER_METHOD_MAX_LENGTH + 1))).toMatch(/100 文字以内/);
});

test("ひとことは任意で、100 文字まで", () => {
  const ok = (sellerNote: string) =>
    validateLotForm({ ...valid, sellerNote }, NOW).sellerNote;
  expect(ok("")).toBeUndefined();
  expect(ok("あ".repeat(SELLER_NOTE_MAX_LENGTH))).toBeUndefined();
  expect(ok("あ".repeat(SELLER_NOTE_MAX_LENGTH + 1))).toMatch(/100 文字以内/);
});

test("プロフィールの文字数は、絵文字 1 つを 1 文字と数える（DB の char_length と同じ）", () => {
  expect(charCount("🐟")).toBe(1);
  expect("🐟".length).toBe(2); // JS の length だと 2 になる
  const boat = (sellerBoat: string) =>
    validateLotForm({ ...valid, sellerBoat }, NOW).sellerBoat;
  expect(boat("🐟".repeat(SELLER_BOAT_MAX_LENGTH))).toBeUndefined();
  expect(boat("🐟".repeat(SELLER_BOAT_MAX_LENGTH + 1))).toBeDefined();
});

test("toLotInsert：プロフィールは前後の空白を除き、空欄は null にする", () => {
  const row = toLotInsert(
    {
      ...valid,
      sellerBoat: " 第三海幸丸 ",
      sellerMethod: "   ",
      sellerNote: "よろしくお願いします",
    },
    NOW,
  );
  expect(row.seller_boat).toBe("第三海幸丸");
  expect(row.seller_method).toBeNull();
  expect(row.seller_note).toBe("よろしくお願いします");
});

test("toLotInsert：顔写真の URL を seller_face_url に入れる（無ければ null）", () => {
  expect(toLotInsert(valid, NOW, null, FACE).seller_face_url).toBe(FACE);
  expect(toLotInsert(valid, NOW, null, null).seller_face_url).toBeNull();
  expect(toLotInsert(valid, NOW).seller_face_url).toBeNull();
});

test("initialValues：プロフィールを渡さなければ空、渡せばそのまま入る", () => {
  expect(initialValues(NOW)).toMatchObject(EMPTY_PROFILE);
  expect(
    initialValues(NOW, "山田水産", { ...EMPTY_PROFILE, sellerBoat: "海幸丸" }),
  ).toMatchObject({ seller: "山田水産", sellerBoat: "海幸丸" });
});

// 画面の上限と、DB の check 制約（0012）の上限を同じにしておく
test("プロフィールの上限：DB の check 制約（0012）と同じ", () => {
  const sql = readFileSync(
    // vitest は web/ で動く。jsdom では import.meta.url が file URL にならない
    resolve(process.cwd(), "../supabase/migrations/0012_seller_profile.sql"),
    "utf8",
  );
  const max = (col: string) => {
    const m = new RegExp(
      `check \\(${col} is null or char_length\\(${col}\\) between 1 and (\\d+)\\)`,
    ).exec(sql);
    return m ? Number(m[1]) : null;
  };
  expect(max("seller_boat")).toBe(SELLER_BOAT_MAX_LENGTH);
  expect(max("seller_method")).toBe(SELLER_METHOD_MAX_LENGTH);
  expect(max("seller_note")).toBe(SELLER_NOTE_MAX_LENGTH);
});

test("ブランド（#62）：初期値は空。許可リストのコードか空だけ通し、それ以外は弾く", () => {
  expect(initialValues(NOW).brand).toBe("");
  expect(validateLotForm({ ...valid, brand: "" }, NOW).brand).toBeUndefined();
  expect(
    validateLotForm({ ...valid, brand: "kano_gani" }, NOW).brand,
  ).toBeUndefined();
  expect(validateLotForm({ ...valid, brand: "kaga" }, NOW).brand).toBeTruthy();
  expect(
    validateLotForm({ ...valid, brand: "加能ガニ" }, NOW).brand,
  ).toBeTruthy();
});

test("toLotInsert：ブランドは許可リストのコードだけ入れ、空は null（#62）", () => {
  expect(toLotInsert({ ...valid, brand: "" }, NOW).brand).toBeNull();
  expect(toLotInsert({ ...valid, brand: "noto_torigai" }, NOW).brand).toBe(
    "noto_torigai",
  );
  // validateLotForm を通らなかった値は、送らない
  expect(toLotInsert({ ...valid, brand: "kaga" }, NOW).brand).toBeNull();
});

test("validateSellerProfile：前後の空白を除いて数え、上限を超えた欄だけにメッセージを返す（#70）", () => {
  expect(
    validateSellerProfile({
      sellerBoat: " " + "あ".repeat(30) + " ",
      sellerMethod: "",
      sellerNote: "",
    }),
  ).toEqual({});
  expect(
    validateSellerProfile({
      sellerBoat: "あ".repeat(31),
      sellerMethod: "あ".repeat(100),
      sellerNote: "あ".repeat(101),
    }),
  ).toEqual({
    sellerBoat: "船名は 30 文字以内にしてください",
    sellerNote: "ひとことは 100 文字以内にしてください",
  });
});

test("小分けの数（#66、ADR 0007）：初期値は 1。1〜10 の整数だけ通し、それ以外は弾く", () => {
  expect(initialValues(NOW).portions).toBe("1");
  for (const p of ["1", "2", "3", "4", "7", "10", " 5 "]) {
    expect(
      validateLotForm({ ...valid, portions: p }, NOW).portions,
    ).toBeUndefined();
  }
  for (const p of ["", " ", "0", "11", "100", "-1", "1.5", "1e1", "0x3", "abc"]) {
    expect(validateLotForm({ ...valid, portions: p }, NOW).portions).toBeTruthy();
  }
});

test("parsePortions：整数の数字だけ数にし、範囲の外は null", () => {
  expect(parsePortions("1")).toBe(1);
  expect(parsePortions("10")).toBe(10);
  expect(parsePortions(" 3 ")).toBe(3);
  expect(parsePortions("0")).toBeNull();
  expect(parsePortions("11")).toBeNull();
  expect(parsePortions("2.5")).toBeNull();
  expect(parsePortions("")).toBeNull();
});

test("toLotInsert：小分けの数を portions に入れる（#66）", () => {
  expect(toLotInsert({ ...valid, portions: "4" }, NOW).portions).toBe(4);
  expect(toLotInsert({ ...valid, portions: "2" }, NOW).portions).toBe(2);
  expect(toLotInsert({ ...valid, portions: "7" }, NOW).portions).toBe(7);
  expect(toLotInsert({ ...valid, portions: "10" }, NOW).portions).toBe(10);
  expect(toLotInsert(valid, NOW).portions).toBe(1);
});

test("小分けの数の範囲：DB の check 制約（0016）と同じ（#66、ADR 0007）", () => {
  const sql = readFileSync(
    resolve(process.cwd(), "../supabase/migrations/0016_portions_range.sql"),
    "utf8",
  );
  const m = /check \(portions between (\d+) and (\d+)\)/.exec(sql);
  expect(m).not.toBeNull();
  expect([Number(m?.[1]), Number(m?.[2])]).toEqual([PORTIONS_MIN, PORTIONS_MAX]);
});
