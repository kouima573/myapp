import { describe, expect, it } from "vitest";
import { autoId, kanaToRomaji } from "./autoId";

describe("IDを名前から自動で作る", () => {
  it("turns kana into romaji", () => {
    expect(kanaToRomaji("つきのスライム")).toBe("tsukinosuraimu");
    expect(kanaToRomaji("きょうかい")).toBe("kyoukai");
    expect(kanaToRomaji("しゃちょう")).toBe("shachou");
    expect(kanaToRomaji("がっこう")).toBe("gakkou");
    expect(kanaToRomaji("マッチ")).toBe("matchi");
    expect(kanaToRomaji("月のスライム")).toBeNull();
  });
  it("makes a unique id, or a numbered one for kanji names", () => {
    const used = new Set(["moon-slime", "map-1"]);
    const taken = (id: string) => used.has(id);
    expect(autoId("Moon Slime", "monster", taken)).toBe("moon-slime-2");
    expect(autoId("よるのもり", "map", taken)).toBe("yorunomori");
    expect(autoId("東の湖", "map", taken)).toBe("map-2");
    expect(autoId("", "map", () => false)).toBe("map-1");
  });
});
