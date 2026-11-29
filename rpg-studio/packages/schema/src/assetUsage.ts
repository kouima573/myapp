/**
 * 素材の使用状況: どの素材（絵・曲・効果音・フォント）を、ゲームのどこで使っているか。
 * - project.json・マップ・会話・イベント・データベース・ルールの JSON を全部たどり、素材IDと同じ文字列を探す
 *   （ほかの種類のIDを入れる欄は除く）。モジュールの場面の引数（ノベルの背景など）も見つかる
 * - タイル画像は、マップで実際に使っているタイルの種類から数える
 * - スクリプト（.ts）は、素材IDを引用符で書いている所
 * 純粋関数（工房の画面でも CLI でも使う）。見つけた場所には、工房でその場所を開くための行き先を付ける。
 */
import type { AssetEntry } from "./formats";

export type AssetNav =
  | { section: "map"; mapId: string; select?: { kind: "npc" | "entity" | "interactable" | "portal" | "region"; id: string } }
  | { section: "story" | "database" | "rules" | "scripts" | "projects" | "song" | "checks" | "assets" | "skills" }
  | { section: "data"; file: string };
export interface AssetUse { label: string; nav: AssetNav }
export interface AssetUsage { uses: Map<string, AssetUse[]>; unused: string[] }

/** Keys whose values are ids of other things (items, maps, flags…), never assets. */
const NOT_ASSET_KEYS = new Set(["id", "item", "enemy", "companion", "dialogue", "event", "mapId", "targetMapId", "map", "flag", "var", "set", "value", "ending",
  "trait", "ability", "status", "quest", "achievement", "verb", "signal", "system", "scene", "script", "vehicle", "entity", "npc", "target", "speaker", "label", "name",
  "title", "text", "prompt", "code", "key", "slot", "element", "has", "answer", "contradiction", "objective", "call", "who", "skill", "board", "node", "done", "region", "inRegion", "carrying", "equipped", "custom", "with"]);
/** What the field is, in words. */
const KEY_WORD: Record<string, string> = {
  sprite: "見た目", portrait: "顔", voice: "声", music: "曲", sound: "効果音", image: "絵", bgm: "BGM", ambient: "環境音", battleBackground: "戦闘背景",
  background: "背景", font: "フォント", picture: "一枚絵", bg: "背景",
};
const CUE: Record<string, string> = { cursor: "カーソル", confirm: "決定", cancel: "キャンセル", bump: "壁に当たる", hit: "攻撃が当たる", hurt: "ダメージ", heal: "回復", encounter: "戦闘開始", victory: "勝利", defeat: "敗北", door: "場所移動", item: "アイテム入手", save: "セーブ", menu: "メニュー", text: "文字送り" };
const MAP_LIST: Record<string, { word: string; kind?: "npc" | "entity" | "interactable" | "portal" | "region" }> = {
  npcs: { word: "人物", kind: "npc" }, entities: { word: "", kind: "entity" }, interactables: { word: "", kind: "interactable" }, portals: { word: "出入口", kind: "portal" }, regions: { word: "領域", kind: "region" },
};
const DB_LIST: Record<string, string> = { enemies: "敵", items: "アイテム", companions: "仲間", abilities: "技", traits: "特性", statuses: "状態", skillBoards: "スキルボード" };

type Json = unknown;
const isObj = (v: Json): v is Record<string, Json> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const nameOf = (o: Record<string, Json>) => [o.name, o.label, o.speaker, o.title, o.id].find(x => typeof x === "string") as string | undefined;

export function assetUsage(texts: Record<string, string>, assets: Pick<AssetEntry, "id" | "kind">[]): AssetUsage {
  const ids = new Set(assets.map(a => a.id));
  const uses = new Map<string, AssetUse[]>(assets.map(a => [a.id, []]));
  const add = (id: string, use: AssetUse) => { const list = uses.get(id); if (list && !list.some(u => u.label === use.label)) list.push(use); };
  const parse = (file: string): Json => { try { return texts[file] === undefined ? undefined : JSON.parse(texts[file]!); } catch { return undefined; } };
  const project = parse("project.json") as Record<string, Json> | undefined;
  if (!project) return { uses, unused: assets.map(a => a.id) };
  const maps = (Array.isArray(project.maps) ? project.maps : []) as Array<{ id: string; path: string; title?: string }>;
  const path = (k: string, d: string) => (typeof project[k] === "string" ? project[k] as string : d);
  const dialoguesPath = path("dialoguesPath", "dialogues/dialogues.json"), eventsPath = path("eventsPath", "events/events.json");
  const databasePath = path("databasePath", "database.json"), tilesPath = path("tilesetPath", "tiles.json"), rulesPath = path("rulesPath", "rules.json");

  /** Walks a JSON value; `describe` turns the path (keys from the root) into a label and a place to open. */
  const walk = (root: Json, describe: (keys: string[], owners: Array<Record<string, Json>>) => AssetUse) => {
    const visit = (v: Json, keys: string[], owners: Array<Record<string, Json>>) => {
      if (Array.isArray(v)) { v.forEach((c, i) => visit(c, [...keys, String(i)], owners)); return; }
      if (!isObj(v)) return;
      const nextOwners = [...owners, v];
      for (const [k, c] of Object.entries(v)) {
        if (typeof c === "string") { if (ids.has(c) && !NOT_ASSET_KEYS.has(k)) add(c, describe([...keys, k], nextOwners)); }
        else visit(c, [...keys, k], nextOwners);
      }
    };
    visit(root, [], []);
  };
  const leaf = (keys: string[]) => KEY_WORD[keys[keys.length - 1]!] ?? "";

  // project.json
  walk(project, keys => {
    const [a, b, c] = keys;
    const go: AssetNav = { section: "data", file: "project.json" };
    if (a === "player") return { label: "主人公の見た目", nav: go };
    if (a === "titleScreen") return { label: "タイトル画面の背景", nav: go };
    if (a === "audio" && b === "battle") return { label: "戦闘の曲", nav: { section: "song" } };
    if (a === "audio" && b === "victory") return { label: "勝利の曲", nav: { section: "song" } };
    if (a === "audio" && b === "sfx" && c) return { label: `効果音「${CUE[c] ?? c}」`, nav: { section: "assets" } };
    if (a === "intro") return { label: "ゲームの始まり（オープニング）", nav: go };
    if (a === "vehicles") return { label: `乗り物「${b}」`, nav: go };
    return { label: `ゲーム全体の設定（${a}）`, nav: go };
  });
  // maps
  for (const ref of maps) {
    const m = parse(ref.path);
    if (!isObj(m)) continue;
    const title = (typeof m.title === "string" ? m.title : ref.title) ?? ref.id;
    walk(m, (keys, owners) => {
      const list = MAP_LIST[keys[0]!];
      const what = leaf(keys);
      if (list) {
        const owner = owners[1];
        const id = owner && typeof owner.id === "string" ? owner.id : "";
        const who = owner ? nameOf(owner) ?? id : "";
        return { label: `マップ「${title}」の${list.word}「${who}」${what ? `の${what}` : ""}`, nav: { section: "map", mapId: ref.id, ...(list.kind && id ? { select: { kind: list.kind, id } } : {}) } };
      }
      const top: Record<string, string> = { bgm: "BGM", ambient: "環境音", battleBackground: "戦闘背景", parallax: "遠景", fog: "霧" };
      return { label: `マップ「${title}」の${top[keys[0]!] ?? keys[0]}`, nav: { section: "map", mapId: ref.id } };
    });
  }
  // dialogues & events
  walk(parse(dialoguesPath), (keys, owners) => {
    const d = owners[1];
    return { label: `会話「${d ? `${nameOf(d)}（${String(d.id)}）` : "?"}」${keys.length <= 3 ? `の${leaf(keys) || "設定"}` : `の中の${leaf(keys) || "効果"}`}`, nav: { section: "story" } };
  });
  walk(parse(eventsPath), (keys, owners) => {
    const e = owners[1];
    return { label: `イベント「${e ? nameOf(e) : "?"}」の${leaf(keys) || "効果"}`, nav: { section: "story" } };
  });
  // database
  walk(parse(databasePath), (keys, owners) => {
    const kind = DB_LIST[keys[0]!] ?? keys[0];
    const o = owners[1];
    return { label: `${kind}「${o ? nameOf(o) : "?"}」の${leaf(keys) || "設定"}`, nav: { section: "database" } };
  });
  walk(parse(rulesPath), () => ({ label: "ルール", nav: { section: "rules" } }));

  // tiles: the pictures of the tile codes the maps really use
  const tileset = parse(tilesPath) as { atlas?: string; tiles?: Array<{ code: string; atlas?: string; name?: string }> } | undefined;
  if (tileset?.tiles) {
    const used = new Set<string>();
    for (const ref of maps) {
      const m = parse(ref.path) as { rows?: string[]; layers?: Array<{ rows?: string[] }>; overlays?: Array<{ cells?: Array<{ code?: string }> }> } | undefined;
      for (const row of [...(m?.rows ?? []), ...(m?.layers ?? []).flatMap(l => l.rows ?? [])]) for (const ch of Array.from(row)) used.add(ch);
      for (const o of m?.overlays ?? []) for (const c of o.cells ?? []) if (c.code) used.add(c.code);
    }
    const perAtlas = new Map<string, string[]>();
    for (const t of tileset.tiles) {
      const atlas = t.atlas ?? tileset.atlas;
      if (atlas && used.has(t.code)) perAtlas.set(atlas, [...(perAtlas.get(atlas) ?? []), t.name ?? t.code]);
    }
    for (const [atlas, names] of perAtlas) add(atlas, { label: `マップのタイル ${names.length}種（${names.slice(0, 4).join("・")}${names.length > 4 ? "…" : ""}）`, nav: { section: "map", mapId: maps[0]?.id ?? "" } });
  }
  // scripts
  for (const [file, text] of Object.entries(texts)) {
    if (!/\.(ts|js)$/.test(file)) continue;
    for (const id of ids) if (text.includes(`"${id}"`) || text.includes(`'${id}'`)) add(id, { label: `スクリプト「${file}」`, nav: { section: "data", file } });
  }
  return { uses, unused: assets.map(a => a.id).filter(id => !uses.get(id)?.length) };
}
