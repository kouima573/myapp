import { describe, expect, it } from "vitest";
import { GENRES } from "../../modules/src/genres";
import { MODULES } from "../../modules/src/index";
import { GIMMICK_IDS } from "../../schema/src/gimmicks";
import { SECTION_GROUPS } from "../../../studio/src/lib/navigation";
import { findGenres, findParts, IDEA_PARTS } from "./ideaParts";

describe("発想 → 使える部品", () => {
  it("ふつうの言葉から部品を見つける（届ける・夜・謎）", () => {
    const ids = findParts("夜だけ開く郵便局で、町の人に手紙を届ける。宛先の謎を推理する").map(h => h.part.id);
    expect(ids).toEqual(expect.arrayContaining(["errand", "time", "mystery"]));
  });

  it("ジャンル名を書けばジャンル地図から、部品からも関連するジャンルを見つける", () => {
    const names = findGenres("ローグライクで脱出ゲーム").map(g => g.genre.id);
    expect(names).toEqual(expect.arrayContaining(["roguelike", "escape-room"]));
    expect(findGenres("毎日畑を育てる").map(g => g.genre.id)).toContain("farming");
  });

  it("何も当てはまらなければ空（勝手に決めない）", () => {
    expect(findParts("ぽ")).toEqual([]);
  });

  it("部品が指すしかけ・モジュール・ジャンル・画面は、すべて実在する", () => {
    const sections = new Set(SECTION_GROUPS.flatMap(g => g.ids));
    for (const p of IDEA_PARTS) {
      if (p.gimmick) expect(GIMMICK_IDS).toContain(p.gimmick);
      if (p.module) expect(Object.keys(MODULES), p.id).toContain(p.module);
      for (const g of p.genres ?? []) expect(GENRES.map(x => x.id), `${p.id}: ${g}`).toContain(g);
      if (p.go) expect(sections.has(p.go.section), `${p.id}: ${p.go.section}`).toBe(true);
      expect(new Set(IDEA_PARTS.map(x => x.id)).size).toBe(IDEA_PARTS.length);
    }
  });
});
