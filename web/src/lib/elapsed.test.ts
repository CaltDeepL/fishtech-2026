import { describe, expect, it } from "vitest";
import { formatElapsed } from "./elapsed";

const landed = "2026-11-27T00:00:00.000Z";
const at = (ms: number) => new Date(new Date(landed).getTime() + ms);
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

describe("formatElapsed", () => {
  it("1 分未満は「水揚げ直後」", () => {
    expect(formatElapsed(landed, at(0))).toBe("水揚げ直後");
    expect(formatElapsed(landed, at(59 * SEC))).toBe("水揚げ直後");
  });

  it("1 分以上 1 時間未満は分", () => {
    expect(formatElapsed(landed, at(MIN))).toBe("水揚げから 1 分");
    expect(formatElapsed(landed, at(59 * MIN + 59 * SEC))).toBe(
      "水揚げから 59 分",
    );
  });

  it("1 時間以上 24 時間未満は時間（切り捨て）", () => {
    expect(formatElapsed(landed, at(HOUR))).toBe("水揚げから 1 時間");
    expect(formatElapsed(landed, at(5 * HOUR + 59 * MIN))).toBe(
      "水揚げから 5 時間",
    );
    expect(formatElapsed(landed, at(23 * HOUR + 59 * MIN))).toBe(
      "水揚げから 23 時間",
    );
  });

  it("24 時間以上は日（切り捨て）", () => {
    expect(formatElapsed(landed, at(24 * HOUR))).toBe("水揚げから 1 日");
    expect(formatElapsed(landed, at(49 * HOUR))).toBe("水揚げから 2 日");
  });

  it("時刻が進むと表示も進む", () => {
    expect(formatElapsed(landed, at(2 * HOUR))).not.toBe(
      formatElapsed(landed, at(3 * HOUR)),
    );
  });

  it("水揚げが未来（端末の時計ずれ）でも「水揚げ直後」", () => {
    expect(formatElapsed(landed, at(-HOUR))).toBe("水揚げ直後");
  });

  it("日時として読めない値は空文字（表示しない）", () => {
    expect(formatElapsed("not-a-date", at(0))).toBe("");
  });
});
