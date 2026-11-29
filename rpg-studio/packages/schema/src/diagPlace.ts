/**
 * エラーの場所を作り手の言葉に: 検証の「database.json › skillBoards.0.nodes.1」や「maps/village.json › npcs[scout].dialogues[0]」を、
 * 「スキルボード「剣の道」の2つ目のパネル「強打」」「マップ「苔森の村」の人物「リオ」の1つ目の会話の指定」のように言い換え、
 * 工房でその場所を開く行き先を付ける。番号は実際のデータを引いて名前に直す。純粋関数（工房とテストで使う）。
 */
import type { AssetNav } from "./assetUsage";
import type { Diagnostic } from "./validate";

export interface DiagnosticPlace {
  /** 「スキルボード「剣の道」の2つ目のパネル「強打」」. Empty when the file itself is the place. */
  where: string;
  /** What the file is (「敵・アイテム・仲間など」「マップ「苔森の村」」…). */
  file: string;
  nav: AssetNav;
}

type Json = unknown;
type Token = string | number | { id: string };
const isObj = (v: Json): v is Record<string, Json> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** Names of lists and fields, as the creator calls them. */
const LIST_WORD: Record<string, string> = {
  skillBoards: "スキルボード", nodes: "パネル", enemies: "敵", items: "アイテム", abilities: "技", companions: "仲間", traits: "特性", statuses: "状態異常",
  dialogues: "会話", events: "イベント", rules: "ルール", npcs: "人物", portals: "出入口", interactables: "調べる物", entities: "動く物", regions: "領域",
  lines: "セリフ", choices: "選択肢", effects: "効果", otherwise: "条件に合わないときの効果", afterDone: "済んだあとの効果", actions: "行動", drops: "落とす物",
  options: "選択肢", then: "そのときの効果", else: "そうでないときの効果", states: "状態", learn: "覚える技", maps: "マップ", tiles: "タイル", assets: "素材",
  tracks: "パート", intro: "始まりの効果", requires: "前提のパネル", cost: "消費", chat: "雑談", tints: "色調", steps: "手順", achievements: "実績", quests: "クエスト",
};
const KEY_WORD: Record<string, string> = {
  when: "条件", visibleWhen: "見える条件", hidden: "隠す条件", statMods: "能力値", slot: "装備枠", sprite: "見た目", portrait: "顔", dialogue: "会話の指定",
  event: "イベントの指定", use: "使ったとき", stats: "能力値", start: "開始位置", player: "主人公", leveling: "成長", battle: "戦闘", elements: "属性",
  equipmentSlots: "装備枠", flags: "フラグ", variables: "変数", audio: "音", titleScreen: "タイトル画面", gameOver: "ゲームオーバー", menu: "メニュー",
  modify: "数値の書き換え", chance: "確率", rows: "地面", bgm: "BGM", script: "スクリプト", element: "属性", resist: "属性の効きやすさ", party: "仲間の設定",
  targetMapId: "行き先のマップ", target: "対象", item: "アイテムの指定", enemy: "敵の指定", flag: "フラグの指定", var: "変数の指定", value: "値", id: "ID",
};
const MAP_SELECT: Record<string, "npc" | "entity" | "interactable" | "portal" | "region"> = { npcs: "npc", entities: "entity", interactables: "interactable", portals: "portal", regions: "region" };

/** "a.0.b[id].c[2]" → ["a", 0, "b", {id}, "c", 2] */
export function placeTokens(at: string): Token[] {
  const out: Token[] = [];
  for (const m of at.matchAll(/([^.[\]]+)|\[([^\]]*)\]/g)) {
    if (m[1] !== undefined) out.push(/^\d+$/.test(m[1]) ? Number(m[1]) : m[1]);
    else if (m[2] !== undefined) out.push(/^\d+$/.test(m[2]) ? Number(m[2]) : { id: m[2] });
  }
  return out;
}

const nameOf = (o: Json): string | undefined => {
  if (!isObj(o)) return undefined;
  for (const k of ["name", "label", "title", "speaker", "description", "id"]) { const v = o[k]; if (typeof v === "string" && v.trim()) return v.length > 24 ? `${v.slice(0, 24)}…` : v; }
  return undefined;
};

interface ProjectRefs { maps?: Array<{ id: string; path: string; title?: string }>; databasePath?: string; dialoguesPath?: string; eventsPath?: string; rulesPath?: string; tilesetPath?: string; assetsPath?: string }

function fileKind(file: string, project: ProjectRefs): { word: string; nav: AssetNav; mapId?: string } {
  const data: AssetNav = { section: "data", file };
  if (file === "project.json") return { word: "ゲーム全体の設定", nav: data };
  const map = project.maps?.find(m => m.path === file);
  if (map) return { word: `マップ「${map.title ?? map.id}」`, nav: { section: "map", mapId: map.id }, mapId: map.id };
  if (file === (project.databasePath ?? "database.json")) return { word: "敵・アイテム・仲間など", nav: { section: "database" } };
  if (file === (project.dialoguesPath ?? "dialogues/dialogues.json")) return { word: "会話", nav: { section: "story" } };
  if (file === (project.eventsPath ?? "events/events.json")) return { word: "イベント", nav: { section: "story" } };
  if (file === (project.rulesPath ?? "rules.json")) return { word: "ルール", nav: { section: "rules" } };
  if (file === (project.tilesetPath ?? "tiles.json")) return { word: "タイル", nav: data };
  if (file === (project.assetsPath ?? "assets.json") || /\.song\.json$/.test(file)) return { word: /\.song\.json$/.test(file) ? `曲（${file}）` : "素材の一覧", nav: { section: "assets" } };
  if (/^tests\//.test(file)) return { word: `自動テスト（${file.replace(/^tests\//, "")}）`, nav: { section: "checks" } };
  if (/\.ts$/.test(file)) return { word: `スクリプト（${file}）`, nav: { section: "scripts" } };
  return { word: file, nav: data };
}

/** Where a diagnostic is, in words, with a place to open in the studio. */
export function diagnosticPlace(d: Diagnostic, texts: Record<string, string>): DiagnosticPlace {
  let project: ProjectRefs = {};
  try { project = JSON.parse(texts["project.json"] ?? "{}") as ProjectRefs; } catch { /* broken project.json */ }
  const file = d.file ?? "";
  const kind = fileKind(file, project);
  let nav = kind.nav;
  let root: Json;
  try { root = texts[file] === undefined ? undefined : JSON.parse(texts[file]!); } catch { root = undefined; }
  const toks = d.at ? placeTokens(d.at) : [];
  const words: string[] = [];
  let node: Json = root;
  const topList = toks[0];
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k]!;
    if (typeof t !== "string") continue; // stray index: already used below
    const container = isObj(node) ? node[t] : undefined;
    const next = toks[k + 1];
    const isIndex = typeof next === "number" || (typeof next === "object" && next !== null);
    if (isIndex) {
      const list = Array.isArray(container) ? container : [];
      const index = typeof next === "number" ? next : list.findIndex(x => isObj(x) && x.id === (next as { id: string }).id);
      const item = index >= 0 ? list[index] : undefined;
      const noun = LIST_WORD[t] ?? KEY_WORD[t];
      let name = typeof item === "string" ? undefined : nameOf(item) ?? (typeof next === "object" ? (next as { id: string }).id : undefined);
      // dialogues share speakers: add the first line so two of リオ's dialogues can be told apart
      if (t === "dialogues" && k === 0 && isObj(item) && Array.isArray(item.lines)) {
        const first = item.lines[0];
        const line = typeof first === "string" ? first : isObj(first) && typeof first.text === "string" ? first.text : "";
        if (line) name = `${name ?? ""}：${line.length > 14 ? `${line.slice(0, 14)}…` : line}`;
      }
      if (noun) {
        const topLevel = k === 0;
        if (t === "lines") words.push(`${index + 1}行目のセリフ`);
        else if (t === "effects" || t === "then" || t === "else" || t === "otherwise" || t === "afterDone" || t === "intro") words.push(`${index + 1}つ目の${noun}${isObj(item) && typeof item.type === "string" ? `（${item.type}）` : ""}`);
        else if (topLevel || typeof next === "object") words.push(`${noun}「${name ?? index + 1}」`);
        else words.push(`${index + 1}つ目の${noun}${name ? `「${name}」` : ""}`);
      }
      // the map screen can select people and things directly
      if (k === 0 && kind.mapId && MAP_SELECT[t] && isObj(item) && typeof item.id === "string") nav = { section: "map", mapId: kind.mapId, select: { kind: MAP_SELECT[t]!, id: item.id } };
      node = item; k++;
    } else {
      const word = (k === 0 && file === "project.json" ? KEY_WORD[t] ?? t : KEY_WORD[t] ?? LIST_WORD[t]);
      if (word) words.push(word);
      node = container;
    }
  }
  // database lists live on different screens
  if (file === (project.databasePath ?? "database.json") && typeof topList === "string") {
    if (topList === "skillBoards") nav = { section: "skills" };
    else if (topList === "traits") nav = { section: "rules" };
    else if (topList === "statuses") nav = { section: "data", file };
  }
  return { where: words.join("の"), file: kind.word, nav };
}

/** 「敵・アイテム・仲間など › スキルボード「剣の道」の2つ目のパネル: 同じ位置に…」 */
export function friendlyDiagnostic(d: Diagnostic, texts: Record<string, string>): string {
  const place = diagnosticPlace(d, texts);
  const where = place.where ? (place.file.startsWith("マップ") || place.file === "ゲーム全体の設定" ? `${place.file}の${place.where}` : place.where) : place.file;
  return `${where ? `${where}: ` : ""}${d.message}`;
}
