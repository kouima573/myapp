/**
 * しかけ箱: 鍵のかかった扉・スイッチで開く道・お店・仲間になる人などを、マップの1か所をクリックするだけで置く。
 * 必要な会話・イベント・フラグ・アイテム・敵・仲間・部屋もまとめて作る（すでにある物はできるだけ使う）。
 * 置いたあとは普通のデータなので、マップ・会話・データベースの画面で自由に直せる。
 * 純粋関数: プロジェクトのファイル（パス → テキスト）を受け取り、変わったファイルだけを返す。
 */
export const GIMMICK_IDS = ["talker", "sign", "chest", "locked-door", "switch-gate", "push-rock", "shop", "inn", "companion", "monster", "house", "errand", "ending"] as const;
export type GimmickId = (typeof GIMMICK_IDS)[number];

export interface GimmickInfo { id: GimmickId; label: string; what: string; after: string; words: string[] }
export const GIMMICKS: GimmickInfo[] = [
  { id: "talker", label: "話しかけると答える人", what: "クリックした所に人を置き、セリフを2行付けます", after: "セリフは「会話・イベント」で書き換えられます", words: ["話す", "会話", "村人", "町の人", "住人", "人"] },
  { id: "sign", label: "看板", what: "調べると文字が出る看板", after: "文字は「会話・イベント」のイベントで書き換えられます", words: ["看板", "案内", "張り紙", "メモ", "書き置き"] },
  { id: "chest", label: "宝箱", what: "開けるとアイテムが手に入る（1回だけ）", after: "中身は「会話・イベント」のイベントで変えられます", words: ["宝箱", "宝", "拾う", "アイテム", "手に入れる"] },
  { id: "locked-door", label: "鍵のかかった扉と鍵", what: "クリックした所が通れない扉になり、近くに鍵を置きます。鍵を持って調べると開きます", after: "鍵の置き場所はマップで動かせます", words: ["鍵", "扉", "開ける", "閉じ込め", "密室", "脱出"] },
  { id: "switch-gate", label: "スイッチで開く道", what: "クリックした所が通れない柵になり、近くにスイッチを置きます。押すと道が開きます", after: "スイッチと柵の場所はマップで動かせます", words: ["スイッチ", "仕掛け", "レバー", "からくり", "道が開く", "ギミック"] },
  { id: "push-rock", label: "押せる岩", what: "歩いてぶつかると1マス動く岩（道をふさぐ・パズルに）", after: "いくつも置いて、押しパズルにできます", words: ["押す", "岩", "倉庫番", "パズル", "箱", "動かす"] },
  { id: "shop", label: "お店", what: "話しかけると買い物ができる店主（お金の変数も用意します）", after: "売る品物と値段は「会話・イベント」の会話で変えられます", words: ["店", "お店", "買う", "売る", "商人", "お金", "商売"] },
  { id: "inn", label: "宿屋", what: "お金を払って泊まると全回復", after: "値段は「会話・イベント」の会話で変えられます", words: ["宿", "宿屋", "休む", "泊まる", "回復", "眠る"] },
  { id: "companion", label: "仲間になる人", what: "話しかけて「仲間にする」を選ぶと、一緒に戦ってくれます", after: "強さや技は「敵・アイテム・仲間」で変えられます", words: ["仲間", "パーティー", "相棒", "一緒に", "旅の仲間", "連れ"] },
  { id: "monster", label: "見えている敵", what: "近づくと追いかけてきて、ぶつかると戦闘。倒すと消えます", after: "敵の強さは「敵・アイテム・仲間」で変えられます", words: ["敵", "モンスター", "戦う", "バトル", "ボス", "追いかけ", "魔物"] },
  { id: "house", label: "家の中へ（部屋を作ってつなぐ）", what: "クリックした所が戸口になり、中の部屋（新しいマップ）を作って行き来できるようにします", after: "部屋は「マップ」で選んで描き足せます", words: ["家", "部屋", "建物", "中に入る", "店の中", "城", "ダンジョン", "洞窟"] },
  { id: "errand", label: "お使い（届け物）", what: "頼む人と受け取る人を置きます。品物を預かって届けるとお礼がもらえます", after: "品物の名前やセリフは「会話・イベント」で変えられます", words: ["届ける", "配達", "お使い", "手紙", "荷物", "頼まれる", "郵便", "依頼"] },
  { id: "ending", label: "エンディングの場所", what: "調べるとエンディングになる場所（終わり方）", after: "結末の文は project.json の endings（「データ」画面）で変えられます", words: ["エンディング", "終わり", "結末", "ゴール", "クリア"] },
];

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export interface GimmickResult { files: Record<string, string>; message: string }

const fmt = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;

class Draft {
  files: Record<string, string> = {};
  private cache: Record<string, Json> = {};
  constructor(private texts: Record<string, string>) {}
  json(path: string): Json {
    if (!this.cache[path]) {
      const t = this.texts[path];
      if (t === undefined) throw new Error(`${path} がありません`);
      try { this.cache[path] = JSON.parse(t) as Json; } catch { throw new Error(`${path} がJSONとして壊れているので、しかけを置けません（「データ」画面で直してください）`); }
    }
    return this.cache[path]!;
  }
  create(path: string, value: Json) { if (this.texts[path] !== undefined || this.cache[path]) throw new Error(`${path} はもうあります`); this.cache[path] = value; }
  done(): Record<string, string> {
    for (const [p, v] of Object.entries(this.cache)) { const text = fmt(v); if (this.texts[p] !== text) this.files[p] = text; }
    return this.files;
  }
}

function uniqueId(base: string, taken: Set<string>): string {
  if (!taken.has(base)) { taken.add(base); return base; }
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) { taken.add(`${base}-${i}`); return `${base}-${i}`; }
}

interface Ctx {
  d: Draft; project: Json; map: Json; mapPath: string; x: number; y: number;
  dialogues: Json; events: Json; db: Json; tiles: Array<{ code: string; name?: string; passable?: boolean }>;
  ids: Set<string>; assets: Array<{ id: string; kind: string }>;
}

const tileAt = (map: Json, x: number, y: number) => Array.from(String(map.rows[y]))[x]!;
function setTile(map: Json, x: number, y: number, code: string) {
  const row = Array.from(String(map.rows[y])); row[x] = code; map.rows[y] = row.join("");
}
const tileByName = (c: Ctx, names: string[]) => names.map(n => c.tiles.find(t => t.name === n)?.code).find(Boolean);
const passable = (c: Ctx, code: string) => c.tiles.find(t => t.code === code)?.passable !== false && code !== " ";
const occupied = (map: Json, x: number, y: number) => ["npcs", "portals", "interactables", "entities"].some(k => (map[k] as Json[] | undefined ?? []).some(o => o.x === x && o.y === y));

/** A free walkable cell near (x, y), at least `minR` steps away, nearest first. */
function nearFree(c: Ctx, minR = 1): [number, number] {
  const { map, x, y } = c;
  for (let r = minR; r <= Math.max(4, minR + 3); r++) for (const [dx, dy] of [[0, r], [-r, 0], [r, 0], [0, -r], [-r, r], [r, r], [-r, -r], [r, -r]] as const) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
    if (!occupied(map, nx, ny) && passable(c, tileAt(map, nx, ny)) && !(c.project.start?.mapId === map.id && c.project.start.x === nx && c.project.start.y === ny)) return [nx, ny];
  }
  throw new Error("近くに空いている場所がありません。広い所をクリックしてください");
}

const sprite = (c: Ctx, prefer: string[], kind = "character") => {
  const own = c.assets.filter(a => a.kind === kind);
  return prefer.find(p => own.some(a => a.id === p)) ?? own.find(a => a.id !== c.project.player?.sprite)?.id;
};

function addDialogue(c: Ctx, base: string, speaker: string, lines: string[], extra: Json = {}): string {
  const taken = new Set<string>((c.dialogues.dialogues as Json[]).map(x => x.id));
  const id = uniqueId(base, taken);
  c.dialogues.dialogues.push({ id, speaker, lines, effects: [], choices: [], ...extra });
  return id;
}
function addEvent(c: Ctx, base: string, label: string, extra: Json): string {
  const taken = new Set<string>((c.events.events as Json[]).map(x => x.id));
  const id = uniqueId(base, taken);
  c.events.events.push({ id, label, effects: [], otherwise: [], once: false, afterDone: [], ...extra });
  return id;
}
function addFlag(c: Ctx, base: string, description: string): string {
  c.project.flags ??= {};
  const id = uniqueId(base, new Set(Object.keys(c.project.flags)));
  c.project.flags[id] = { initial: false, description };
  return id;
}
function addItem(c: Ctx, base: string, item: Json): string {
  const id = uniqueId(base, new Set<string>((c.db.items as Json[]).map(i => i.id)));
  c.db.items.push({ id, ...item });
  return id;
}
/** A healing item to give or sell: an existing one, or 「やくそう」. */
function healItem(c: Ctx): Json {
  const found = (c.db.items as Json[]).find(i => (i.heal || i.use) && !i.key && !i.slot);
  if (found) return found;
  const id = addItem(c, "herb", { name: "やくそう", description: "HPを少し回復する", heal: 10, price: 8 });
  return (c.db.items as Json[]).find(i => i.id === id)!;
}
function gold(c: Ctx): string {
  c.project.variables ??= {};
  if (!c.project.variables.gold) c.project.variables.gold = { initial: 50, min: 0, label: "ゴールド" };
  return "gold";
}
function enableShop(c: Ctx) { c.project.modules ??= {}; c.project.modules.shop ??= {}; }
const mapId = (c: Ctx, base: string) => uniqueId(base, c.ids);

function ensureFree(c: Ctx) {
  const { map, x, y } = c;
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) throw new Error("マップの外です");
  if (occupied(map, x, y)) throw new Error("そこにはもう何か置いてあります。空いている所をクリックしてください");
  if (c.project.start?.mapId === map.id && c.project.start.x === x && c.project.start.y === y) throw new Error("そこは主人公のスタート位置です。別の所をクリックしてください");
}

const PLACERS: Record<GimmickId, (c: Ctx) => string> = {
  talker(c) {
    const dialogue = addDialogue(c, "talk", "町の人", ["こんにちは！ いい天気だね。", "（このセリフは「会話・イベント」で書き換えられます）"]);
    const id = mapId(c, "person");
    c.map.npcs.push({ id, name: "町の人", x: c.x, y: c.y, facing: "down", sprite: sprite(c, ["village-child", "village-guard", "village-folk-atlas"]), dialogues: [{ dialogue }] });
    return `人（${id}）と会話（${dialogue}）を置きました`;
  },
  sign(c) {
    const event = addEvent(c, "sign", "看板", { effects: [{ type: "message", text: "← 村　　森 →" }] });
    const id = mapId(c, "sign");
    c.map.interactables.push({ id, x: c.x, y: c.y, label: "看板", event, trigger: "action", solid: true, marker: "sign" });
    return `看板（${id}）を置きました。文字はイベント ${event} で変えられます`;
  },
  chest(c) {
    const item = healItem(c);
    const event = addEvent(c, "chest", "宝箱", { once: true, effects: [{ type: "message", text: `宝箱を開けた！ ${item.name}を手に入れた。` }, { type: "giveItem", item: item.id }], afterDone: [{ type: "message", text: "宝箱はからっぽだ。" }] });
    const id = mapId(c, "chest");
    c.map.interactables.push({ id, x: c.x, y: c.y, label: "宝箱", event, trigger: "action", solid: true, marker: "chest" });
    return `宝箱（${id}、中身は${item.name}）を置きました`;
  },
  "locked-door"(c) {
    const closed = tileByName(c, ["岩の隙間（閉）", "木の柵（縦）", "柵", "石垣"]) ?? c.tiles.find(t => t.passable === false && t.code !== " ")?.code;
    if (!closed) throw new Error("通れないタイルが見つかりません");
    const [kx, ky] = nearFree(c, 2);
    const open = addFlag(c, "door-open", "鍵のかかった扉を開けた");
    const taken = addFlag(c, "key-taken", "扉の鍵を拾った");
    const key = addItem(c, "old-key", { name: "古い鍵", description: "どこかの扉の鍵", key: true });
    const original = tileAt(c.map, c.x, c.y);
    setTile(c.map, c.x, c.y, closed);
    c.map.overlays ??= [];
    c.map.overlays.push({ when: { flag: open }, cells: [{ x: c.x, y: c.y, w: 1, h: 1, code: original }] });
    const doorEvent = addEvent(c, "locked-door", "鍵のかかった扉", { when: { item: key }, effects: [{ type: "message", text: "古い鍵を使った。扉が開いた！" }, { type: "takeItem", item: key }, { type: "setFlag", flag: open }], otherwise: [{ type: "message", text: "鍵がかかっている。どこかに鍵があるはずだ。" }] });
    const keyEvent = addEvent(c, "pick-key", "鍵を拾う", { effects: [{ type: "message", text: "古い鍵を拾った！" }, { type: "giveItem", item: key }, { type: "setFlag", flag: taken }] });
    const door = mapId(c, "door"), keyObj = mapId(c, "key");
    c.map.interactables.push({ id: door, x: c.x, y: c.y, label: "扉", event: doorEvent, trigger: "action", solid: false, marker: "none", visibleWhen: { not: { flag: open } } });
    c.map.interactables.push({ id: keyObj, x: kx, y: ky, label: "鍵", event: keyEvent, trigger: "action", solid: true, marker: "sparkle", visibleWhen: { not: { flag: taken } } });
    return `扉（${door}）と鍵（${keyObj}、位置 ${kx},${ky}）を置きました`;
  },
  "switch-gate"(c) {
    const closed = tileByName(c, ["木の柵（縦）", "柵", "石垣", "岩の隙間（閉）"]) ?? c.tiles.find(t => t.passable === false && t.code !== " ")?.code;
    if (!closed) throw new Error("通れないタイルが見つかりません");
    const [sx, sy] = nearFree(c, 2);
    const open = addFlag(c, "gate-open", "スイッチで道が開いた");
    const original = tileAt(c.map, c.x, c.y);
    setTile(c.map, c.x, c.y, closed);
    c.map.overlays ??= [];
    c.map.overlays.push({ when: { flag: open }, cells: [{ x: c.x, y: c.y, w: 1, h: 1, code: original }] });
    const event = addEvent(c, "switch", "スイッチ", { when: { not: { flag: open } }, effects: [{ type: "setFlag", flag: open }, { type: "message", text: "カチッ。……どこかで道が開いた音がした！" }], otherwise: [{ type: "message", text: "スイッチはもう押してある。" }] });
    const sw = mapId(c, "switch");
    c.map.interactables.push({ id: sw, x: sx, y: sy, label: "スイッチ", event, trigger: "action", solid: true, marker: "statue" });
    return `柵とスイッチ（${sw}、位置 ${sx},${sy}）を置きました`;
  },
  "push-rock"(c) {
    const id = mapId(c, "rock");
    c.map.entities.push({ id, name: "岩", x: c.x, y: c.y, states: [{ marker: "statue", solid: true, trigger: "none", pushable: true, effects: [], behavior: { type: "still" } }] });
    return `押せる岩（${id}）を置きました`;
  },
  shop(c) {
    enableShop(c);
    const currency = gold(c);
    const item = healItem(c);
    const dialogue = addDialogue(c, "shop", "店主", ["いらっしゃい！ ゆっくり見ていってね。"], { effects: [{ type: "startScene", system: "shop", scene: "buy", args: { title: "道具屋", currency, items: [{ item: item.id, price: item.price ?? 8 }] } }] });
    const id = mapId(c, "shopkeeper");
    c.map.npcs.push({ id, name: "店主", x: c.x, y: c.y, facing: "down", sprite: sprite(c, ["merchant", "dwarf-smith"]), dialogues: [{ dialogue }] });
    return `お店（${id}）を置きました。お金は変数 ${currency}（はじめ ${c.project.variables[currency].initial}）`;
  },
  inn(c) {
    enableShop(c);
    const currency = gold(c);
    const dialogue = addDialogue(c, "inn", "宿屋の主人", ["旅のおかた、ひと晩いかがですか？"], { effects: [{ type: "startScene", system: "shop", scene: "inn", args: { title: "宿屋", currency, price: 10 } }] });
    const id = mapId(c, "innkeeper");
    c.map.npcs.push({ id, name: "宿屋の主人", x: c.x, y: c.y, facing: "down", sprite: sprite(c, ["village-elder", "village-herbalist"]), dialogues: [{ dialogue }] });
    return `宿屋（${id}、1泊10）を置きました`;
  },
  companion(c) {
    c.db.companions ??= [];
    const look = sprite(c, ["elf-ranger", "beast-hunter", "village-apprentice"]);
    const comp = uniqueId("ally", new Set<string>((c.db.companions as Json[]).map(x => x.id)));
    c.db.companions.push({ id: comp, name: "旅の弓使い", description: "森で出会った弓使い", ...(look ? { sprite: look } : {}), stats: { maxHp: 16, attack: 4, defense: 2 }, actions: [{ name: "矢を放つ", kind: "attack", power: 2 }] });
    const joined = addFlag(c, "ally-joined", "旅の弓使いが仲間になった");
    const dialogue = addDialogue(c, "ally", "旅の弓使い", ["ひとり旅は退屈でね。よかったら一緒に行こうか？"], { choices: [
      { id: "yes", label: "仲間にする", once: true, effects: [{ type: "joinParty", companion: comp }, { type: "setFlag", flag: joined }, { type: "message", text: "旅の弓使いが仲間になった！" }] },
      { id: "no", label: "やめておく", once: false, effects: [{ type: "message", text: "そうか。気が変わったら声をかけてくれ。", speaker: "旅の弓使い" }] },
    ] });
    const id = mapId(c, "archer");
    c.map.npcs.push({ id, name: "旅の弓使い", x: c.x, y: c.y, facing: "down", ...(look ? { sprite: look } : {}), dialogues: [{ dialogue }], visibleWhen: { not: { flag: joined } } });
    return `仲間になる人（${id}、仲間のデータ ${comp}）を置きました`;
  },
  monster(c) {
    let enemy = (c.db.enemies as Json[])[0];
    if (!enemy) {
      const look = sprite(c, ["moss-slime", "cave-bat"], "enemy");
      enemy = { id: "slime", name: "スライム", ...(look ? { sprite: look } : {}), tags: ["monster"], stats: { maxHp: 8, attack: 3, defense: 0 }, actions: [{ name: "体当たり", power: 1 }], drops: [] };
      c.db.enemies.push(enemy);
    }
    const id = mapId(c, "monster");
    const done = `${id}-defeated`;
    // On the map only character pictures can walk around; an enemy picture is shown in battle, so the map uses a glowing mark.
    const walker = c.assets.some(a => a.id === enemy.sprite && a.kind === "character") ? enemy.sprite : undefined;
    c.map.entities.push({ id, name: enemy.name, x: c.x, y: c.y, states: [{
      when: { not: { done } }, ...(walker ? { sprite: walker } : {}), marker: walker ? "none" : "sparkle", solid: true, trigger: "touch",
      effects: [{ type: "message", text: `${enemy.name}が襲いかかってきた！` }, { type: "battle", enemy: enemy.id }, { type: "markDone", id: done }],
      behavior: { type: "chase", range: 4, every: 2 },
    }] });
    return `見えている敵（${id}、${enemy.name}）を置きました`;
  },
  house(c) {
    const floor = tileByName(c, ["木の床", "板張りの床"]) ?? ".";
    const wall = tileByName(c, ["木の壁（腰板と漆喰）", "漆喰壁", "石垣"]) ?? c.tiles.find(t => t.passable === false)?.code ?? "T";
    const door = tileByName(c, ["木戸"]);
    const w = 10, h = 8;
    const room = mapId(c, "room");
    const rows = Array.from({ length: h }, (_, yy) => Array.from({ length: w }, (_, xx) => (xx === 0 || yy === 0 || xx === w - 1 || yy === h - 1 ? wall : floor)).join(""));
    const exitX = Math.floor(w / 2), exitY = h - 1;
    rows[exitY] = rows[exitY]!.slice(0, exitX) + (door ?? floor) + rows[exitY]!.slice(exitX + 1);
    // Back outside: one step below the doorway (or the nearest free cell).
    if (door) setTile(c.map, c.x, c.y, door);
    const below = c.y + 1 < c.map.height && passable(c, tileAt(c.map, c.x, c.y + 1)) && !occupied(c.map, c.x, c.y + 1) ? [c.x, c.y + 1] : nearFree(c);
    const path = `maps/${room}.json`;
    c.d.create(path, { formatVersion: 2, id: room, title: "部屋の中", width: w, height: h, rows, npcs: [], portals: [{ id: "exit", x: exitX, y: exitY, targetMapId: c.map.id, targetX: below[0], targetY: below[1], facing: "down" }], interactables: [], entities: [] });
    c.project.maps.push({ id: room, path, title: "部屋の中" });
    const id = mapId(c, "house-door");
    c.map.portals.push({ id, x: c.x, y: c.y, targetMapId: room, targetX: exitX, targetY: exitY - 1, facing: "up" });
    return `戸口（${id}）と部屋のマップ（${room}）を作りました。「マップ」で部屋を選ぶと中を描けます`;
  },
  errand(c) {
    const [rx, ry] = nearFree(c, 3);
    const parcel = addItem(c, "parcel", { name: "あずかった手紙", description: "届け先に渡す手紙", key: true });
    const doneFlag = addFlag(c, "errand-done", "お使いを済ませた");
    const reward = healItem(c);
    const ask = addDialogue(c, "errand-ask", "依頼人", ["ちょうどよかった！ この手紙を、近くにいる友だちに届けてくれない？"], { effects: [{ type: "giveItem", item: parcel }, { type: "message", text: "あずかった手紙を受け取った。" }] });
    const wait = addDialogue(c, "errand-wait", "依頼人", ["手紙、よろしくね。すぐ近くにいるはずだよ。"]);
    const thanks = addDialogue(c, "errand-thanks", "依頼人", ["届けてくれたんだね。ありがとう！"]);
    const get = addDialogue(c, "errand-receive", "受け取る人", ["手紙？ ……あの子からだ！ わざわざありがとう。", "お礼にこれをどうぞ。"], { effects: [{ type: "takeItem", item: parcel }, { type: "setFlag", flag: doneFlag }, { type: "giveItem", item: reward.id }, { type: "message", text: `${reward.name}をもらった。` }] });
    const idle = addDialogue(c, "errand-idle", "受け取る人", ["こんにちは。友だちから便りがないかなあ。"]);
    const after = addDialogue(c, "errand-after", "受け取る人", ["手紙、何度も読み返しているんだ。"]);
    const asker = mapId(c, "requester"), getter = mapId(c, "receiver");
    c.map.npcs.push({ id: asker, name: "依頼人", x: c.x, y: c.y, facing: "down", sprite: sprite(c, ["village-courier", "village-child"]), dialogues: [{ when: { flag: doneFlag }, dialogue: thanks }, { when: { item: parcel }, dialogue: wait }, { dialogue: ask }] });
    c.map.npcs.push({ id: getter, name: "受け取る人", x: rx, y: ry, facing: "down", sprite: sprite(c, ["village-herbalist", "village-elder"]), dialogues: [{ when: { flag: doneFlag }, dialogue: after }, { when: { item: parcel }, dialogue: get }, { dialogue: idle }] });
    return `依頼人（${asker}）と受け取る人（${getter}、位置 ${rx},${ry}）を置きました`;
  },
  ending(c) {
    c.project.endings ??= {};
    const end = uniqueId("ending", new Set(Object.keys(c.project.endings)));
    c.project.endings[end] = { title: "おしまい", text: "ここまで遊んでくれて、ありがとう。" };
    const event = addEvent(c, "goal", "エンディング", { effects: [{ type: "message", text: "長い旅が、ここで終わる。" }, { type: "ending", ending: end }] });
    const id = mapId(c, "goal");
    c.map.interactables.push({ id, x: c.x, y: c.y, label: "旅の終わり", event, trigger: "action", solid: true, marker: "sparkle" });
    return `エンディングの場所（${id}、結末 ${end}）を置きました`;
  },
};

/** Places a gimmick on a map at (x, y). Throws an Error with a message for the person when it cannot. */
export function placeGimmick(texts: Record<string, string>, mapIdArg: string, kind: GimmickId, x: number, y: number): GimmickResult {
  const d = new Draft(texts);
  const project = d.json("project.json");
  const ref = (project.maps as Json[] | undefined)?.find(m => m.id === mapIdArg);
  if (!ref) throw new Error(`マップ ${mapIdArg} がありません`);
  const map = d.json(ref.path);
  for (const k of ["npcs", "portals", "interactables", "entities"]) map[k] ??= [];
  const dialogues = d.json(project.dialoguesPath ?? "dialogues/dialogues.json");
  const events = d.json(project.eventsPath ?? "events/events.json");
  const db = d.json(project.databasePath ?? "database.json");
  db.items ??= []; db.enemies ??= [];
  const tiles = texts[project.tilesetPath ?? "tiles.json"] ? (d.json(project.tilesetPath ?? "tiles.json").tiles as Ctx["tiles"]) : [];
  const assets = texts[project.assetsPath ?? "assets.json"] ? (d.json(project.assetsPath ?? "assets.json").assets as Ctx["assets"]) : [];
  // ids used on this map and map ids (so new ones never clash)
  const ids = new Set<string>([...(project.maps as Json[]).map(m => m.id), ...["npcs", "portals", "interactables", "entities", "regions"].flatMap(k => (map[k] as Json[] | undefined ?? []).map(o => o.id))]);
  const c: Ctx = { d, project, map, mapPath: ref.path, x, y, dialogues, events, db, tiles, ids, assets };
  ensureFree(c);
  const message = PLACERS[kind](c);
  return { files: d.done(), message };
}
