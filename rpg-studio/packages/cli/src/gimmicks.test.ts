import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadProjectContent } from "../../schema/src/validate";
import { GIMMICK_IDS, placeGimmick, type GimmickId } from "../../schema/src/gimmicks";
import { moduleDiagnostics, withModules } from "../../modules/src/index";
import { runScenario, ScenarioSchema } from "../../engine/src/scenario";
import { blankProject } from "../../../studio/src/lib/blank";

const SAMPLE = path.resolve(__dirname, "../../../projects/sample-rpg");
function sampleTexts(): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.(json|md)$/.test(e.name)) out[path.relative(SAMPLE, p).split(path.sep).join("/")] = fs.readFileSync(p, "utf8"); } };
  walk(SAMPLE);
  return out;
}
const fresh = () => blankProject(sampleTexts(), { id: "g", title: "しかけ" });
const apply = (texts: Record<string, string>, kind: GimmickId, x: number, y: number) => {
  const r = placeGimmick(texts, "start", kind, x, y);
  return { texts: { ...texts, ...r.files }, message: r.message };
};
function errorsOf(texts: Record<string, string>) {
  const loaded = loadProjectContent(texts);
  const diags = [...loaded.diagnostics, ...(loaded.content ? moduleDiagnostics(loaded.content) : [])];
  return diags.filter(d => d.severity === "error").map(d => `${d.file}: ${d.message}`);
}
function play(texts: Record<string, string>, steps: unknown[]) {
  const content = loadProjectContent(texts).content!;
  return runScenario(content, withModules(content, []), ScenarioSchema.parse({ name: "t", steps }));
}

describe("しかけ箱", () => {
  it("13種類すべてを1枚のマップに置いても、検証エラーが出ない", () => {
    let t = fresh();
    const spots: Record<GimmickId, [number, number]> = {
      talker: [2, 2], sign: [4, 2], chest: [6, 2], "locked-door": [9, 2], "switch-gate": [12, 2], "push-rock": [2, 5], shop: [2, 8], inn: [4, 8],
      companion: [6, 9], monster: [13, 9], house: [10, 6], errand: [4, 5], ending: [13, 5],
    };
    for (const id of GIMMICK_IDS) { const r = apply(t, id, ...spots[id]); t = r.texts; expect(r.message).toBeTruthy(); }
    expect(errorsOf(t), errorsOf(t).join("\n")).toEqual([]);
    const project = JSON.parse(t["project.json"]!);
    expect(project.modules.shop).toBeDefined();
    expect(project.variables.gold.initial).toBe(50);
    expect(project.maps.map((m: { id: string }) => m.id)).toContain("room");
  });

  it("置けない所（スタート位置・物がある所・マップの外）では、理由を言って止まる", () => {
    const t = fresh();
    expect(() => placeGimmick(t, "start", "chest", 7, 7)).toThrow(/スタート位置/);
    const r = apply(t, "chest", 3, 3).texts;
    expect(() => placeGimmick(r, "start", "sign", 3, 3)).toThrow(/もう何か/);
    expect(() => placeGimmick(t, "start", "sign", 40, 3)).toThrow(/外/);
  });

  /** Where a placed thing is (npcs / interactables by id). */
  const at = (texts: Record<string, string>, id: string) => {
    const map = JSON.parse(texts["maps/start.json"]!) as Record<string, Array<{ id: string; x: number; y: number }>>;
    const o = [...map.npcs!, ...map.interactables!].find(x => x.id === id)!;
    return { x: o.x, y: o.y };
  };
  /** Walk to the cell below and talk to / examine it. */
  const visit = (p: { x: number; y: number }) => [{ walkTo: { x: p.x, y: p.y + 1 } }, { face: "up" }, { interact: true }, { advance: "all" }];

  it("鍵のかかった扉: 鍵を拾って調べると開き、通れるようになる（自動プレイで確認）", () => {
    const t = apply(fresh(), "locked-door", 10, 3).texts;
    const key = at(t, "key");
    expect(Math.abs(key.x - 10) + Math.abs(key.y - 3)).toBeGreaterThanOrEqual(2); // a little away from the door
    const result = play(t, [
      ...visit(key), { expect: { items: { "old-key": 1 } } },
      ...visit({ x: 10, y: 3 }), { expect: { flags: { "door-open": true }, items: { "old-key": 0 } } },
      { move: "up" }, { expect: { at: { x: 10, y: 3 } } },
    ]);
    expect(result.ok, JSON.stringify(result, null, 1).slice(0, 600)).toBe(true);
  });

  it("スイッチで開く道: スイッチを押すと柵が消える", () => {
    const t = apply(fresh(), "switch-gate", 10, 3).texts;
    const result = play(t, [...visit(at(t, "switch")), { expect: { flags: { "gate-open": true } } }, { walkTo: { x: 10, y: 3 } }, { expect: { at: { x: 10, y: 3 } } }]);
    expect(result.ok, JSON.stringify(result, null, 1).slice(0, 600)).toBe(true);
  });

  it("お使い: 頼まれた手紙を届けるとお礼がもらえる（受け取る人は少し離れた所）", () => {
    const t = apply(fresh(), "errand", 4, 4).texts;
    const receiver = at(t, "receiver");
    expect(Math.abs(receiver.x - 4) + Math.abs(receiver.y - 4)).toBeGreaterThanOrEqual(3);
    const result = play(t, [
      ...visit(at(t, "requester")), { expect: { items: { parcel: 1 } } },
      ...visit(receiver), { expect: { flags: { "errand-done": true }, items: { parcel: 0 } } },
    ]);
    expect(result.ok, JSON.stringify(result, null, 1).slice(0, 800)).toBe(true);
  });
});
