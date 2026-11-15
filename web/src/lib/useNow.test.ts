import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useNow } from "./useNow";

afterEach(() => vi.useRealTimers());

test("1 秒ごとに now が進み、アンマウントでタイマーが消える", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-15T03:00:00.000Z"));
  const { result, unmount } = renderHook(() => useNow());
  const first = result.current.getTime();
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(result.current.getTime()).toBe(first + 1000);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
