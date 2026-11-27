import { expect, test } from "vitest";
import type { WantedFish } from "./auction";
import { deliveryNote } from "./wanted";

const fish = (o: Partial<WantedFish>): WantedFish => ({
  id: "11111111-1111-4111-8111-111111111111",
  seller: "輪島港 山田水産",
  species: "ノドグロ",
  method: "神経締め",
  origin: "石川県輪島",
  landed_at: "2026-11-27T05:30:00+09:00",
  description: null,
  portions: 1,
  lot_portions: [{ id: "p1", no: 1, sold_at: null }],
  photo_url: null,
  buyer: null,
  buyer_region: null,
  buyer_kind: "business",
  sold_at: null,
  starts_at: "2026-11-27T09:00:00+09:00",
  duration_sec: 900,
  ...o,
});

test("売れていないときは、まだ売れていないと言う（屋号・地域は出さない）", () => {
  expect(deliveryNote(fish({}))).toEqual({
    sold: false,
    text: "まだ売れていません",
  });
});

test("売れたら「地域の屋号に届きます」", () => {
  expect(
    deliveryNote(
      fish({
        buyer: "銀座の寿司店",
        buyer_region: "関東",
        buyer_kind: "business",
        sold_at: "2026-11-27T09:00:00+09:00",
      }),
    ),
  ).toEqual({ sold: true, text: "関東の銀座の寿司店に届きます" });
});

test("売れたが地域が無い（0009 より前の購入）ときは、屋号だけで「屋号に届きます」", () => {
  expect(
    deliveryNote(
      fish({ buyer: "銀座の寿司店", sold_at: "2026-11-27T09:00:00+09:00" }),
    ).text,
  ).toBe("銀座の寿司店に届きます");
});

test("sold_at が無ければ、buyer が入っていても売れた扱いにしない", () => {
  expect(deliveryNote(fish({ buyer: "銀座の寿司店" })).sold).toBe(false);
});

test("消費者が買った魚は、名前を出さず、地域だけ出す（#49）", () => {
  const note = deliveryNote(
    fish({
      buyer: "はなこ",
      buyer_kind: "consumer",
      buyer_region: "九州",
      sold_at: "2026-11-27T09:00:00+09:00",
    }),
  );
  expect(note).toEqual({
    sold: true,
    text: "売れました（九州の個人の方に届きます）",
  });
  expect(note.text).not.toContain("はなこ");
});

test("消費者が買ったが地域が無いときは、「売れました」だけ", () => {
  expect(
    deliveryNote(
      fish({
        buyer: "はなこ",
        buyer_kind: "consumer",
        sold_at: "2026-11-27T09:00:00+09:00",
      }),
    ),
  ).toEqual({ sold: true, text: "売れました" });
});
