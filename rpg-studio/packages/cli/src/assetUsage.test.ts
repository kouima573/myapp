import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assetUsage } from "../../schema/src/assetUsage";

function projectTexts(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!["source", "tools", "assets"].includes(e.name)) walk(p); } else if (/\.(json|ts)$/.test(e.name)) out[path.relative(dir, p).split(path.sep).join("/")] = fs.readFileSync(p, "utf8"); } };
  walk(dir);
  return out;
}
const ROOT = path.resolve(__dirname, "../../../projects");

describe("素材の使用状況", () => {
  const texts = projectTexts(path.join(ROOT, "lock-on-the-ripper"));
  const assets = (JSON.parse(texts["assets.json"]!) as { assets: Array<{ id: string; kind: never }> }).assets;
  const { uses, unused } = assetUsage(texts, assets);
  const labels = (id: string) => (uses.get(id) ?? []).map(u => u.label);

  it("人物の絵・顔・曲・タイトル・タイル画像を、使っている場所の言葉で見つける", () => {
    expect(labels("chr-victor")).toContain("マップ「ブラックベル廃駅」の人物「ヴィクター・アシュフォード」の見た目");
    expect(labels("chr-arthur")).toContain("主人公の見た目");
    expect(labels("face-henry").some(l => l.startsWith("会話「ヘンリー・ブラックウッド"))).toBe(true);
    expect(labels("song-station")).toContain("マップ「ブラックベル廃駅」のBGM");
    expect(labels("song-debate")).toContain("イベント「皆を集める」の曲"); // played by an effect, not a map
    expect(labels("title-art")).toContain("タイトル画面の背景");
    expect(labels("chr-shadow")).toContain("マップ「地下通路と機械区画」の「霧の影」の見た目");
    expect(labels("lib-tiles-dungeon")[0]).toMatch(/^マップのタイル \d+種/);
  });

  it("どこからも使っていない素材を挙げる（見本の主人公・見本の戦闘曲・割り当てていない効果音）", () => {
    expect(unused).toEqual(expect.arrayContaining(["adventurer", "song-battle", "sfx-confirm"]));
    expect(unused).not.toContain("chr-arthur");
  });

  it("効果音は project.json の割り当て（決定・カーソル…）を言葉で示す", () => {
    const t = projectTexts(path.join(ROOT, "sample-rpg"));
    const a = (JSON.parse(t["assets.json"]!) as { assets: Array<{ id: string; kind: never }> }).assets;
    const u = assetUsage(t, a).uses;
    expect((u.get("sfx-confirm") ?? []).map(x => x.label)).toContain("効果音「決定」");
  });

  it("人物を選ぶ行き先は、そのマップのその人物", () => {
    const nav = uses.get("chr-iris")![0]!.nav;
    expect(nav).toEqual({ section: "map", mapId: "station", select: { kind: "npc", id: "iris" } });
  });

  it("ほかの種類のIDを入れる欄（アイテム・フラグなど）と同じ文字列は数えない", () => {
    const t = { ...texts, "events/events.json": JSON.stringify({ formatVersion: 2, events: [{ id: "e", label: "テスト", effects: [{ type: "giveItem", item: "song-battle" }] }] }) };
    expect(assetUsage(t, assets).unused).toContain("song-battle");
  });
});
