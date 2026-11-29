import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyChangeSet, diagnosticPlace, friendlyDiagnostic, loadProjectContent, parseChangeSet, placeTokens } from "../../schema/src/index";
import { readProjectTexts } from "./load";

const root = path.resolve(__dirname, "../../../projects/sample-rpg");

describe("エラーの場所を作り手の言葉に", () => {
  it("reads both styles of places", () => {
    expect(placeTokens("skillBoards.0.nodes.1")).toEqual(["skillBoards", 0, "nodes", 1]);
    expect(placeTokens("npcs[scout].dialogues[0]")).toEqual(["npcs", { id: "scout" }, "dialogues", 0]);
    expect(placeTokens("events[a.b].effects[2].then[0]")).toEqual(["events", { id: "a.b" }, "effects", 2, "then", 0]);
  });

  it("names the place from the data and says where to open it", async () => {
    const { texts } = await readProjectTexts(root);
    // a schema error inside a new skill board (index style)
    const set = parseChangeSet("```rpg-change\n" + JSON.stringify({ changes: [{ op: "put", target: "skillboard:sword", value: { name: "剣の道", nodes: [{ id: "a", name: "剣の心得", q: 0, r: 0, start: true }, { id: "b", name: "強打", q: 0, r: 0 }] } }] }) + "\n```").set!;
    const next = applyChangeSet(texts, set).texts;
    const d = loadProjectContent(next).diagnostics.find(x => x.severity === "error")!;
    expect(d.at).toMatch(/^skillBoards\.0\.nodes\.1/);
    const place = diagnosticPlace(d, next);
    expect(place.where).toBe("スキルボード「剣の道」の2つ目のパネル「強打」");
    expect(place.nav).toEqual({ section: "skills" });
    expect(friendlyDiagnostic(d, next)).toMatch(/^スキルボード「剣の道」の2つ目のパネル「強打」: 同じ位置/);

    // a reference error on a map person (id style): opens the map with the person selected
    const village = JSON.parse(texts["maps/village.json"]!);
    const npc = village.npcs[0];
    const broken = { ...texts, "maps/village.json": JSON.stringify({ ...village, npcs: [{ ...npc, dialogues: [{ dialogue: "no-such" }] }, ...village.npcs.slice(1)] }) };
    const ref = loadProjectContent(broken).diagnostics.find(x => x.severity === "error" && x.file === "maps/village.json")!;
    expect(ref).toBeTruthy();
    const refPlace = diagnosticPlace(ref, broken);
    expect(refPlace.nav).toEqual({ section: "map", mapId: "village", select: { kind: "npc", id: npc.id } });
    expect(friendlyDiagnostic(ref, broken)).toContain(`マップ「${village.title}」の人物「${npc.name}」`);
  });
});
