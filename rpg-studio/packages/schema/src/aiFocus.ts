/**
 * 「AIで作る」の対象（画面ごと）: 工房の各画面から、その画面のデータだけに絞った依頼文（focusPack）を作るための定義。
 * - kinds: AIが変えてよいデータの種類（変更案の target の種類）
 * - settings: 一緒に見せて、変えてもよい project.json の項目（setting:<名前>）
 * - show: 今の内容を丸ごと見せる種類（多すぎるときは依頼に出てくるものを優先し、残りはIDだけ）
 * - notes: 形だけでは分からない意味（座標の取り方・覚える条件など）
 * - ideas: 画面に出す「頼み方の例」
 * 工房の中ではAIを呼ばない。作り手が依頼文をチャットのAI（ChatGPT・Claude など）に貼り、返事を工房に貼り戻す。
 */
import { z } from "zod";
import {
  AbilitySchema, CompanionSchema, DialogueSchema, EnemySchema, EntitySchema, GameEventSchema, GameMapSchema, InteractableSchema, ItemSchema,
  NpcSchema, PortalSchema, ProjectManifestSchema, RegionSchema, RuleSchema, SkillBoardSchema, StatusSchema, TraitSchema,
} from "./formats";

export interface AiFocus {
  id: string;
  label: string;
  kinds: string[];
  settings: string[];
  show: string[];
  notes: string[];
  ideas: string[];
  /** A small valid value of the first kind (shown as the answer example when the game has none yet). */
  example?: unknown;
}

const manifestShape = (ProjectManifestSchema as unknown as { shape: Record<string, z.ZodType> }).shape;
const recordValue = (s: unknown): unknown => {
  let def = (s as { _zod?: { def?: { type: string; innerType?: unknown; valueType?: unknown } } })._zod?.def;
  while (def && (def.type === "default" || def.type === "optional")) def = (def.innerType as { _zod?: { def?: typeof def } })._zod?.def;
  return def?.valueType;
};

/** The schema the studio validates one piece of data of this kind with (for the shape description). */
export function schemaOfKind(kind: string): unknown {
  switch (kind) {
    case "item": return ItemSchema;
    case "enemy": return EnemySchema;
    case "ability": return AbilitySchema;
    case "trait": return TraitSchema;
    case "companion": return CompanionSchema;
    case "status": return StatusSchema;
    case "skillboard": return SkillBoardSchema;
    case "rule": return RuleSchema;
    case "dialogue": return DialogueSchema;
    case "event": return GameEventSchema;
    case "map": return GameMapSchema;
    case "npc": return NpcSchema;
    case "interactable": return InteractableSchema;
    case "portal": return PortalSchema;
    case "entity": return EntitySchema;
    case "region": return RegionSchema;
    case "flag": return recordValue(manifestShape.flags);
    case "variable": return recordValue(manifestShape.variables);
    default: return undefined;
  }
}
/** The schema of one project.json item (setting:<key>). */
export const schemaOfSetting = (key: string): unknown => manifestShape[key];

const SETTINGS_FOR_GAME = ["title", "start", "player", "party", "leveling", "battle", "elements", "equipmentSlots", "inventory", "verbs", "menu", "book", "achievements", "quests", "endings", "sets", "intro", "titleScreen", "gameOver", "ui", "display", "minimap", "autosave", "audio", "vehicles", "credits", "demo"];

export const AI_FOCUS: AiFocus[] = [
  {
    id: "skillboards", label: "スキルボード", kinds: ["skillboard", "ability", "trait"], settings: ["leveling"], show: ["skillboard"],
    notes: [
      "パネルは六角形のマスに並びます。q・r は斜めの座標（axial）で、(q, r) の隣は (q+1, r) (q−1, r) (q, r+1) (q, r−1) (q+1, r−1) (q−1, r+1) の6つです。同じ (q, r) に2つ置けません",
      "覚え始められるのは start: true のパネルか、もう覚えたパネルの隣です。requires を書いたパネルは、そこに書いたパネルを全部覚えたときだけ覚えられます",
      "スキルポイントはレベルアップでもらいます（setting:leveling の skillPoints）。cost はそのパネルを覚えるのに使うポイントです",
      "abilities・traits は覚えている間に付く技・特性のIDです。まだない技・特性は ability:<ID> / trait:<ID> で一緒に作ってください。statMods は能力値の上乗せ、effects は覚えた瞬間に1回だけ起きることです",
      "owner は hero（主人公）か、仲間（companion）のIDです。hidden の条件を満たすまで ？ で表示され、覚えられません",
    ],
    ideas: ["剣士のスキルボードを作って（20マスくらい。攻撃の道と守りの道に分かれる）", "今のボードに回復魔法の枝を足して", "覚えるのに要るポイントを見直して、序盤は安く・奥は高く"],
    example: { id: "sword", name: "剣の道", owner: "hero", nodes: [
      { id: "sword-1", name: "剣の心得", icon: "剣", q: 0, r: 0, start: true, cost: 1, statMods: { attack: 2 } },
      { id: "sword-2", name: "鍛えた腕", icon: "攻", q: 1, r: 0, cost: 2, statMods: { attack: 3 } },
      { id: "guard-1", name: "守りの心得", icon: "盾", q: 0, r: 1, cost: 1, statMods: { defense: 2 } },
    ] },
  },
  {
    id: "rules", label: "ルール・特性・状態異常", kinds: ["rule", "trait", "status", "flag", "variable"], settings: ["battle", "elements", "verbs"], show: ["rule", "trait", "status"],
    notes: [
      "ルールは「いつ（on）」「どんなとき（when）」「何をする（effects）」の組です。on: step=1歩ごと、tick=時間ごと、mapEnter=マップに入ったとき、battleStart・turnEnd・victory・defeat=戦闘、dealDamage・takeDamage・lethalDamage=ダメージのとき、bump=ぶつかったとき、examine=調べたとき、verb=動詞を使ったとき、signal=合図、auto=条件を満たしたとき",
      "modify はその場の数値を書き換えます（dealDamage・takeDamage で damage、ほか hp）。Expr の { \"ctx\": \"damage\" } でその場のダメージを読めます。once は1回だけ（battle=戦闘ごと、map=マップごと、game=ゲームで1回）",
      "特性（trait）は主人公・仲間・敵に付く性質です。ルールの when に { \"trait\": \"<ID>\" } を書くと、その特性があるときだけ働くルールになります",
      "状態異常（status）は毒・眠り・攻撃アップなど。効果 addStatus / removeStatus で付け外しします",
      "新しいフラグ・変数は flag:<ID> / variable:<ID> で宣言してから使ってください",
    ],
    ideas: ["毒の沼を歩くと1歩ごとにHPが1減るルール", "夜（変数 hour が18以上）だけ敵が強くなるルール", "炎の属性と、炎に弱い特性を作って"],
    example: { id: "night-danger", on: "takeDamage", when: { var: "hour", op: ">=", value: 18 }, modify: { damage: { percent: [{ ctx: "damage" }, 150] } }, description: "夜は受けるダメージが1.5倍" },
  },
  {
    id: "items", label: "アイテム・装備", kinds: ["item", "ability", "status"], settings: ["equipmentSlots", "inventory"], show: ["item"],
    notes: ["装備品は slot（setting:equipmentSlots にある装備枠のID）と能力値の上乗せ（statMods）を持ちます。使える道具は use（使える場所 where と効果 effects）を持ちます。heal は使うと回復するHP", "お店で売る物は price を付けます。ストーリー用の大事な物は key: true（売れない・捨てられない）", "element は属性（setting:elements のID）、resist は属性ごとの受けるダメージの割合（100=普通）"],
    ideas: ["回復薬を3段階（小・中・大）で作って", "炎の剣（攻撃+5、炎属性）と木の盾を作って", "鍵や手紙など、ストーリーで使う大事な物を3つ"],
  },
  {
    id: "enemies", label: "敵", kinds: ["enemy", "ability", "status"], settings: ["battle", "elements"], show: ["enemy"],
    notes: ["actions に行動を書きます（name・power=強さ・when=使う条件・effects=追加の効果・target=one/all・hits=回数）。drops は倒したときに落とす物（chance は％）、exp はもらえる経験値です", "resist は属性ごとの受けるダメージの割合（100=普通、200=弱点、0=効かない）、immune は効かない状態異常のIDです", "見た目（sprite・background・bgm）は、このゲームにある素材のIDだけ使えます。分からなければ省いてください（工房で後から選べます）"],
    ideas: ["最初の森の弱い敵を3種類（スライム系・虫系・鳥系）", "3ターンごとに大技を使うボス", "毒を使う敵と、その毒を消す道具"],
  },
  {
    id: "companions", label: "仲間", kinds: ["companion", "skillboard", "dialogue", "event"], settings: ["party"], show: ["companion"],
    notes: ["仲間は効果 joinParty で加わり、leaveParty で抜けます（会話の選択肢やイベントの effects から）", "仲間の戦い方は actions（kind: attack=攻撃・heal=回復・guard=守る、power=強さ、when=使う条件）。chat は旅の途中の雑談（when で場面を選ぶ）", "仲間専用のスキルボードを作るときは skillboard の owner に仲間のIDを書きます"],
    ideas: ["回復が得意な仲間を1人（加わる会話も一緒に）", "仲間の行動を、HPが減ったら回復する形に", "仲間との雑談を、場所ごとに3つ"],
  },
  {
    id: "abilities", label: "技・魔法", kinds: ["ability", "status"], settings: ["elements"], show: ["ability"],
    notes: ["kind: battle=戦闘で使う技、field=フィールドで使う技、passive=持っているだけで効く能力。使う技は use（mpCost などの消費と効果 effects）を持ちます", "覚えるのは効果 unlockAbility、スキルボードのパネル、setting:leveling の learn（レベルで覚える）です", "状態異常を付ける技は、効果 addStatus を使い、まだない状態異常は status:<ID> で一緒に作ってください"],
    ideas: ["炎・氷・雷の攻撃魔法を1つずつ", "全体回復の魔法", "敵を眠らせる技と、眠りの状態異常"],
  },
  {
    id: "story", label: "会話・イベント", kinds: ["dialogue", "event", "flag", "variable", "test"], settings: ["quests", "endings", "intro"], show: ["dialogue", "event"],
    notes: [
      "会話の lines は1行ずつのセリフです。choices で選択肢、effects で会話のあとに起きること（フラグ・アイテム・仲間など）を書きます",
      "イベントは調べる物（interactable）や出入口から呼ばれる、効果の並びです。once: true で1回だけ",
      "人物にどの会話を話させるかは、マップの人物（npc）の dialogues に書きます。今回の依頼で必要なら npc:<マップID>/<ID> も変えてください",
    ],
    ideas: ["村長の会話に「引き受ける・断る」の選択肢を付けて", "鍵を持っていると開く扉のイベント", "結末を2つに分けて（仲間を助けたかどうか）"],
  },
  {
    id: "map", label: "このマップ", kinds: ["map", "npc", "interactable", "portal", "entity", "region", "dialogue", "event", "flag"], settings: [], show: [],
    notes: [
      "rows はマップの地面で、1文字が1マスです（下のタイル一覧の記号）。行の数は height、各行の文字数は width と同じにしてください",
      "人物・調べる物・出入口の x・y はマスの位置です（左上が 0, 0）。通れないタイルの上には置かないでください",
      "マップ全体を put するときは、今の内容の人物・出入口なども全部書き写してください（書かなかったものは消えます）。人物1人だけ足すときは npc:<マップID>/<ID> を使うと安全です",
      "暗さと明かりは light（darkness 0〜1、player: { radius, color, flicker }、sources: [{ x, y, radius, color }]、tiles: { \"<記号>\": { radius, color } }）、天気は weather（[{ kind: \"rain\"|\"snow\"|\"fog\", intensity: 0〜1 }]）で書けます。map を put して足してください",
    ],
    ideas: ["この部屋に宝箱を2つと見張りを1人置いて", "右の端に、隣のマップへの出入口を作って", "床を塗り替えて、真ん中に噴水のある広場に"],
  },
  {
    id: "settings", label: "ゲーム全体の設定", kinds: ["setting", "flag", "variable"], settings: SETTINGS_FOR_GAME, show: [],
    notes: [
      "setting:<名前> で project.json の項目を丸ごと置き換えます（成長 leveling・戦闘 battle・属性 elements・装備枠 equipmentSlots・メニュー menu・図鑑 book・実績 achievements・クエスト quests・結末 endings・タイトル画面 titleScreen・ゲームオーバー gameOver・ウィンドウの見た目 ui など）",
      "変えない設定は書かないでください。マップ・ファイルの場所・ゲームのIDは変えられません",
    ],
    ideas: ["レベルの上がり方をゆるやかに（最大20レベル、HPは毎回5ずつ）", "図鑑と、5つの実績を作って", "ウィンドウの色を和風に（墨色と朱色）", "ゲームオーバー画面の文を物語に合わせて"],
  },
];

export const aiFocus = (id: string): AiFocus | undefined => AI_FOCUS.find(f => f.id === id);
