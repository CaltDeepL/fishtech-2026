import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@/lib/ask", () => ({ requestAnswer: vi.fn() }));

import { AskPanel } from "./AskPanel";
import { requestAnswer, type AskOutcome } from "@/lib/ask";

const ID = "11111111-1111-4111-8111-111111111111";

const ask = vi.mocked(requestAnswer);
const input = () =>
  screen.getByLabelText("魚について質問する") as HTMLInputElement;
const submit = () => screen.getByRole("button", { name: "聞く" });
const type = (v: string) => fireEvent.change(input(), { target: { value: v } });

beforeEach(() => {
  ask.mockResolvedValue({
    ok: true,
    text: "石川県輪島です。",
    source: "gemini",
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("質問を送ると audience・質問・lotId で requestAnswer が呼ばれ、答えが出る", async () => {
  render(<AskPanel audience="consumer" lotId={ID} />);
  type("産地は？");
  fireEvent.click(submit());
  expect(await screen.findByText("石川県輪島です。")).toBeTruthy();
  expect(ask).toHaveBeenCalledWith({
    audience: "consumer",
    question: "産地は？",
    lotId: ID,
  });
});

test("業者版は lotId を送らない", async () => {
  render(<AskPanel audience="buyer" />);
  type("いちばん安いのは？");
  fireEvent.click(submit());
  await screen.findByText("石川県輪島です。");
  expect(ask).toHaveBeenCalledWith({
    audience: "buyer",
    question: "いちばん安いのは？",
    lotId: null,
  });
});

test("質問が空（空白だけ）のときは、送れない", () => {
  render(<AskPanel audience="buyer" />);
  expect((submit() as HTMLButtonElement).disabled).toBe(true);
  type("   ");
  expect((submit() as HTMLButtonElement).disabled).toBe(true);
  fireEvent.submit(input().closest("form") as HTMLFormElement);
  expect(ask).not.toHaveBeenCalled();
});

test("待っている間は「調べています」を出し、ボタンを押せなくして、二重に送らない", async () => {
  let resolve!: (v: AskOutcome) => void;
  ask.mockReturnValue(new Promise<AskOutcome>((r) => (resolve = r)));
  render(<AskPanel audience="buyer" />);
  type("産地は？");
  fireEvent.click(submit());
  fireEvent.submit(input().closest("form") as HTMLFormElement); // Enter の連打を想定
  expect(screen.getByRole("region", { name: "答え" }).textContent).toContain(
    "調べています",
  );
  expect((submit() as HTMLButtonElement).disabled).toBe(true);
  expect(ask).toHaveBeenCalledTimes(1);

  resolve({ ok: true, text: "答え", source: "groq" });
  expect(await screen.findByText("答え")).toBeTruthy();
  expect(
    screen.getByRole("region", { name: "答え" }).textContent,
  ).not.toContain("調べています");
  expect((submit() as HTMLButtonElement).disabled).toBe(false);
});

test("失敗したら案内を出し、入力は残るので、もう一度送れる", async () => {
  ask.mockResolvedValueOnce({
    ok: false,
    error: "通信に失敗しました。もう一度試してください",
  });
  render(<AskPanel audience="buyer" />);
  type("産地は？");
  fireEvent.click(submit());
  expect((await screen.findByRole("alert")).textContent).toContain(
    "通信に失敗しました",
  );
  expect(input().value).toBe("産地は？");
  fireEvent.click(submit());
  expect(await screen.findByText("石川県輪島です。")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("定型の案内（template）は、答えとは見た目を分ける", async () => {
  ask.mockResolvedValue({
    ok: true,
    text: "いま質問に答えられません",
    source: "template",
  });
  render(<AskPanel audience="buyer" />);
  type("産地は？");
  fireEvent.click(submit());
  const el = await screen.findByText("いま質問に答えられません");
  expect(el.closest("[data-source]")?.getAttribute("data-source")).toBe(
    "template",
  );
});

test("新しい質問を送ると、前の答えは消える", async () => {
  let resolve!: (v: AskOutcome) => void;
  render(<AskPanel audience="buyer" />);
  type("1 つめ");
  fireEvent.click(submit());
  await screen.findByText("石川県輪島です。");
  ask.mockReturnValue(new Promise<AskOutcome>((r) => (resolve = r)));
  type("2 つめ");
  fireEvent.click(submit());
  expect(screen.queryByText("石川県輪島です。")).toBeNull();
  resolve({ ok: true, text: "次の答え", source: "gemini" });
  await waitFor(() => expect(screen.getByText("次の答え")).toBeTruthy());
});

const chips = () =>
  screen.getAllByRole("button").filter((b) => b.textContent !== "聞く");
const chipTexts = () => chips().map((b) => b.textContent);

test("消費者版には「旬は？」「おすすめの食べ方」「締め方って？」の候補があり、値段・購入の語は無い", () => {
  render(<AskPanel audience="consumer" lotId={ID} />);
  expect(chipTexts()).toEqual(["旬は？", "おすすめの食べ方", "締め方って？"]);
  for (const t of chipTexts())
    expect(t).not.toMatch(/円|値段|価格|いくら|安|買|購入/);
});

test("業者版の候補は、消費者版と別のもの", () => {
  const { unmount } = render(<AskPanel audience="consumer" lotId={ID} />);
  const consumer = chipTexts();
  unmount();
  render(<AskPanel audience="buyer" />);
  expect(chipTexts()).toEqual([
    "いま競り中の魚は？",
    "下限価格がいちばん低いのは？",
    "「食べたい」が多い魚は？",
  ]);
  for (const t of chipTexts()) expect(consumer).not.toContain(t);
});

test("候補を押すと、入力を待たずにそのまま質問が送られ、答えが出る", async () => {
  render(<AskPanel audience="consumer" lotId={ID} />);
  fireEvent.click(screen.getByRole("button", { name: "旬は？" }));
  expect(await screen.findByText("石川県輪島です。")).toBeTruthy();
  expect(ask).toHaveBeenCalledTimes(1);
  expect(ask).toHaveBeenCalledWith({
    audience: "consumer",
    question: "旬は？",
    lotId: ID,
  });
  expect(input().value).toBe("旬は？");
});

test("業者版の候補を押すと、lotId なしで送られる", async () => {
  render(<AskPanel audience="buyer" />);
  fireEvent.click(screen.getByRole("button", { name: "いま競り中の魚は？" }));
  await screen.findByText("石川県輪島です。");
  expect(ask).toHaveBeenCalledWith({
    audience: "buyer",
    question: "いま競り中の魚は？",
    lotId: null,
  });
});

test("答えを待っている間は候補も押せず、連打しても 1 回しか送られない", async () => {
  let resolve!: (v: AskOutcome) => void;
  ask.mockReturnValue(new Promise<AskOutcome>((r) => (resolve = r)));
  render(<AskPanel audience="consumer" lotId={ID} />);
  const chip = screen.getByRole("button", { name: "旬は？" });
  fireEvent.click(chip);
  fireEvent.click(chip);
  for (const b of chips()) expect((b as HTMLButtonElement).disabled).toBe(true);
  expect(ask).toHaveBeenCalledTimes(1);
  resolve({ ok: true, text: "答え", source: "groq" });
  await screen.findByText("答え");
  for (const b of chips())
    expect((b as HTMLButtonElement).disabled).toBe(false);
});

test("質問は 100 字までしか入れられない", () => {
  render(<AskPanel audience="buyer" />);
  expect(input().maxLength).toBe(100);
});

test("Web の出典がある答えは、出典を新しいタブのリンクで並べ、Web の情報だと断る", async () => {
  ask.mockResolvedValue({
    ok: true,
    text: "旬は秋から冬です。",
    source: "claude",
    sources: [{ url: "https://example.jp/nodoguro", title: "ノドグロの旬" }],
  });
  render(<AskPanel audience="consumer" lotId={ID} />);
  type("旬は？");
  fireEvent.click(submit());
  const link = await screen.findByRole("link", { name: "ノドグロの旬" });
  expect(link.getAttribute("href")).toBe("https://example.jp/nodoguro");
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  const region = screen.getByRole("region", { name: "答え" });
  expect(region.textContent).toContain(
    "出品されている魚そのものの情報ではありません",
  );
  expect(region.textContent).not.toContain("情報だけから答えています");
});

test("出典が無い答えは、今までどおり「出品されている魚の情報だけから」と出す", async () => {
  render(<AskPanel audience="buyer" />);
  type("産地は？");
  fireEvent.click(submit());
  await screen.findByText("石川県輪島です。");
  expect(screen.getByRole("region", { name: "答え" }).textContent).toContain(
    "出品されている魚の情報だけから答えています",
  );
  expect(screen.queryByRole("link")).toBeNull();
});
