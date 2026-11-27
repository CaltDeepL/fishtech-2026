import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { Lot } from "@/lib/auction";
import { TodaySummary } from "./TodaySummary";

afterEach(cleanup);

const NOW = new Date("2026-11-26T06:00:00.000Z");

function lot(overrides: Partial<Lot>): Lot {
  return {
    id: "x",
    seller: "山田水産",
    species: "ノドグロ",
    amount_kg: 2,
    method: "神経締め",
    origin: "石川県",
    landed_at: NOW.toISOString(),
    start_price: 5000,
    floor_price: 3000,
    starts_at: NOW.toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    description: null,
    buyer: null,
    buyer_region: null,
    buyer_kind: "business",
    sold_price: null,
    sold_at: null,
    created_at: NOW.toISOString(),
    wants_count: 0,
    wants_by_reason: {},
    shipping_payer: "seller",
    portions: 1,
    lot_portions: [{ id: "p1", no: 1, sold_at: null }],
    photo_url: null,
    seller_boat: null,
    seller_method: null,
    seller_note: null,
    brand: null,
    seller_face_url: null,
    ...overrides,
  };
}

const item = (name: string) => {
  const term = screen.getByText(name);
  return within(term.parentElement as HTMLElement);
};

test("今日の出品数・売れた件数・売れた量・食べたいの数が出る", () => {
  render(
    <TodaySummary
      now={NOW}
      lots={[
        lot({
          id: "a",
          amount_kg: 2.5,
          wants_count: 4,
          sold_at: NOW.toISOString(),
          buyer: "A",
          sold_price: 4000,
        }),
        lot({ id: "b", amount_kg: 1, wants_count: 1 }),
      ]}
    />,
  );
  expect(screen.getByRole("region", { name: "今日の成果" })).toBeTruthy();
  expect(item("出品").getByText("2 件")).toBeTruthy();
  expect(item("売れた").getByText("1 件")).toBeTruthy();
  expect(item("売れた量").getByText("2.5 kg")).toBeTruthy();
  expect(item("食べたい").getByText("5")).toBeTruthy();
});

test("ロットが無くても 0 で出る", () => {
  render(<TodaySummary now={NOW} lots={[]} />);
  expect(item("出品").getByText("0 件")).toBeTruthy();
  expect(item("売れた量").getByText("0 kg")).toBeTruthy();
});

test("売れた金額は出さない（売れたロットがあっても、値段は画面に出ない）", () => {
  render(
    <TodaySummary
      now={NOW}
      lots={[lot({ sold_at: NOW.toISOString(), buyer: "A", sold_price: 4000 })]}
    />,
  );
  expect(item("売れた").getByText("1 件")).toBeTruthy();
  expect(screen.queryByText(/¥|円|4,000|4000/)).toBeNull();
});
