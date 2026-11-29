import path from "node:path";
import { describe, expect, it } from "vitest";
import { AI_FOCUS, applyChangeSet, describeSchema, effectForms, focusPack, lookup, parseChangeSet, SETTING_KEYS, SkillBoardSchema } from "../../schema/src/index";
import { readProjectTexts } from "./load";
import { tryProposal } from "./chat";

const root = path.resolve(__dirname, "../../../projects/sample-rpg");
const answer = (body: object) => `作りました。\n\`\`\`rpg-change\n${JSON.stringify(body)}\n\`\`\`\n`;

describe("AIで作る（画面ごとの依頼文・スキルボード・全体設定）", () => {
  it("describes shapes from the same schemas the studio validates with", () => {
    const board = describeSchema(SkillBoardSchema);
    expect(board).toContain("q: 整数(-20〜20)");
    expect(board).toContain("hidden?: Condition");
    expect(board).toContain("owner?: 文字 = \"hero\"");
    expect(effectForms().some(line => line.startsWith("{ type: \"giveItem\""))).toBe(true);
  });

  it("builds a pack for every screen with the request, current data, shapes and targets", async () => {
    const { texts } = await readProjectTexts(root);
    for (const focus of AI_FOCUS) {
      const pack = focusPack(texts, focus.id, "テストの依頼", { mapId: "village" });
      expect(pack, focus.id).toContain("## 今回の依頼\nテストの依頼");
      expect(pack, focus.id).toContain("```rpg-change");
      expect(pack, focus.id).toContain("## 効果（Effect）の書き方");
      expect(pack.length, focus.id).toBeLessThan(60000);
    }
    const enemies = focusPack(texts, "enemies", "スライムを強く");
    expect(enemies).toContain("### enemy（敵）");
    expect(enemies).toContain("\"id\": \"moss-slime\"");
    expect(enemies).toContain("setting:battle");
    const map = focusPack(texts, "map", "宝箱を置いて", { mapId: "village" });
    expect(map).toContain("### map:village");
    expect(map).toContain("### タイルの記号");
    // small budget: the mentioned entry first, the rest only by id
    const small = focusPack(texts, "enemies", "コケスライムを強く", { budget: 400 });
    expect(small).toMatch(/ほかに \d+件/);
    expect(small).toMatch(/のうち1件[\s\S]*"id": "moss-slime"/);
  });

  it("takes skill boards, settings and regions from a reply, and validates them", async () => {
    const { texts } = await readProjectTexts(root);
    const reply = answer({ assumptions: [], unresolved: [], changes: [
      { op: "put", target: "ability:power-strike", value: { name: "強打", kind: "battle", use: { mpCost: 3, effects: [{ type: "damage", target: "enemy", amount: 12 }] } } },
      { op: "put", target: "skillboard:sword", value: { name: "剣の道", nodes: [
        { id: "sword-1", name: "剣の心得", q: 0, r: 0, start: true, statMods: { attack: 2 } },
        { id: "sword-2", name: "強打", q: 1, r: 0, cost: 2, abilities: ["power-strike"] },
      ] } },
      { op: "put", target: "setting:leveling", value: { maxLevel: 20, skillPoints: 1 } },
    ] });
    const parsed = parseChangeSet(reply);
    expect(parsed.set).toBeTruthy();
    const applied = applyChangeSet(texts, parsed.set!);
    expect(applied.errors).toEqual([]);
    expect(lookup(applied.texts, "skillboard:sword")?.value).toMatchObject({ id: "sword", name: "剣の道" });
    expect(lookup(applied.texts, "setting:leveling")?.value).toMatchObject({ maxLevel: 20 });
    const checked = await tryProposal(root, texts, reply);
    expect(checked.problems).toEqual([]);
    expect(checked.changed.sort()).toEqual(["database.json", "project.json"]);

    // the board is checked like any other data: two panels on one cell are refused
    const bad = await tryProposal(root, texts, answer({ changes: [{ op: "put", target: "skillboard:bad", value: { name: "x", nodes: [{ id: "a", name: "a", q: 0, r: 0, start: true }, { id: "b", name: "b", q: 0, r: 0 }] } }] }));
    expect(bad.problems.join()).toMatch(/同じ位置/);

    // file paths and the game's identity are not settings
    expect(SETTING_KEYS).not.toContain("maps");
    expect(SETTING_KEYS).toContain("leveling");
    const refused = applyChangeSet(texts, parseChangeSet(answer({ changes: [{ op: "put", target: "setting:maps", value: [] }] })).set!);
    expect(refused.errors.join()).toMatch(/変更できる設定ではありません/);
    // a setting can be a plain value too
    const title = applyChangeSet(texts, parseChangeSet(answer({ changes: [{ op: "put", target: "setting:credits", value: ["音楽: わたし"] }] })).set!);
    expect(title.errors).toEqual([]);
    expect(JSON.parse(title.texts["project.json"]!).credits).toEqual(["音楽: わたし"]);

    // regions live on maps, like people
    const region = applyChangeSet(texts, parseChangeSet(answer({ changes: [{ op: "put", target: "region:village/plaza", value: { x: 2, y: 2, width: 3, height: 2 } }] })).set!);
    expect(region.errors).toEqual([]);
    expect(lookup(region.texts, "region:village/plaza")?.value).toMatchObject({ id: "plaza" });
  });
});
