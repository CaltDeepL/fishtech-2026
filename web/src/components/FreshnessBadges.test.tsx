import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { FreshnessBadges } from "./FreshnessBadges";
import type { Badge } from "@/lib/badges";

afterEach(cleanup);

const brand: Badge = {
  kind: "brand",
  label: "加能ガニ",
  reason: "出品者が申告したブランドです",
  source: { label: "石川県「百万石の極み」", url: "https://example.com/brand" },
};
const popular: Badge = { kind: "popular", label: "人気", reason: "5 人以上" };

test("バッジが空なら何も出さない", () => {
  const { container } = render(<FreshnessBadges badges={[]} detail />);
  expect(container.firstChild).toBeNull();
});

test("一覧（detail なし）は、バッジの文字だけ。根拠も出典も出さない", () => {
  render(<FreshnessBadges badges={[brand, popular]} />);
  expect(screen.getByTestId("fish-badges").textContent).toBe("加能ガニ人気");
  expect(screen.queryByRole("link")).toBeNull();
});

test("魚のページ（detail）は、根拠と、出典のリンク（別タブ）を出す。出典の無いバッジにはリンクが付かない", () => {
  render(<FreshnessBadges badges={[brand, popular]} detail />);
  const links = within(screen.getByTestId("fish-badges")).getAllByRole("link");
  expect(links).toHaveLength(1);
  expect(links[0].getAttribute("href")).toBe("https://example.com/brand");
  expect(links[0].getAttribute("target")).toBe("_blank");
  expect(links[0].getAttribute("rel")).toContain("noreferrer");
  expect(screen.getByTestId("fish-badges").textContent).toContain(
    "5 人以上",
  );
});
