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

test("例の質問を押すと入力に入る（送信はしない）。消費者版の例に値段・購入の語は無い", () => {
  const { unmount } = render(<AskPanel audience="consumer" lotId={ID} />);
  const examples = screen
    .getAllByRole("button")
    .filter((b) => b.textContent !== "聞く");
  expect(examples.length).toBeGreaterThan(0);
  for (const b of examples)
    expect(b.textContent).not.toMatch(/円|値段|価格|いくら|安|買|購入/);
  fireEvent.click(examples[0]!);
  expect(input().value).toBe(examples[0]!.textContent);
  expect(ask).not.toHaveBeenCalled();
  unmount();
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
