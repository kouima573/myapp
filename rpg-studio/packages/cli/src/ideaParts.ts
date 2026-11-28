/**
 * 発想 → 使える部品: 作り手が書いた言葉（「届ける」「夜」「謎」「育てる」…）から、この工房で使える部品と
 * 始め方を見つける。ジャンル名（「ローグライク」「脱出ゲーム」…）はジャンル地図（genres.ts）からも探す。
 * 決めるのは作り手。ここは「こういう部品もあるよ」と知らせるだけで、発想を部品に合わせて削らない。
 * 純粋関数（ブラウザでも CLI でも使う）。
 */
import { GENRES, LEVEL_LABEL, type Genre } from "../../modules/src/genres";
import type { GimmickId } from "../../schema/src/gimmicks";

export interface IdeaPart {
  id: string;
  title: string;
  /** What it gives the game, in plain words. */
  what: string;
  /** Words (or word stems) in the idea that point to this part. */
  words: string[];
  /** Where to start in the studio (section id) and the button label. */
  go?: { section: string; label: string };
  /** A gimmick from the しかけ箱 that does it in one click. */
  gimmick?: GimmickId;
  /** A genre module that plays it (enable it on the 発想 screen). */
  module?: string;
  /** Genre atlas entries with the detailed recipe. */
  genres?: string[];
}

export const IDEA_PARTS: IdeaPart[] = [
  // 人・会話・物語
  { id: "talk", title: "話しかけると答える人", what: "町の人・旅人・不思議な生き物。セリフは何行でも", words: ["話", "会話", "村人", "町の人", "住人", "出会", "セリフ"], gimmick: "talker" },
  { id: "choice", title: "選択肢で変わる会話", what: "「はい／いいえ」や3つの答えで、その後の話や結末が変わる", words: ["選ぶ", "選択", "分岐", "答え", "返事", "告白", "決断"], go: { section: "story", label: "会話・イベントへ" }, genres: ["interactive-drama"] },
  { id: "novel", title: "物語を読ませる場面（ノベル）", what: "背景・立ち絵・選択肢で読ませる場面。RPGの途中に入れても、全部ノベルにしても", words: ["物語", "読む", "ノベル", "紙芝居", "立ち絵", "語り", "小説"], module: "novel", genres: ["visual-novel"] },
  { id: "picture", title: "一枚絵・回想", what: "大事な場面で絵を大きく見せる", words: ["一枚絵", "イラスト", "回想", "思い出", "スチル"], go: { section: "story", label: "会話・イベントへ（効果「一枚絵」）" } },
  { id: "ending", title: "エンディング・結末", what: "調べる・選ぶ・倒すなどで結末へ。結末をいくつも用意できる", words: ["結末", "エンディング", "終わり", "ゴール", "クリア", "マルチエンド"], gimmick: "ending", genres: ["multi-ending"] },
  { id: "name", title: "名前を入れてもらう", what: "主人公やペットの名前を、遊ぶ人に入れてもらう", words: ["名前を", "名付け", "名づけ"], go: { section: "story", label: "会話・イベントへ（効果「文字の入力」）" } },
  // 場所・移動
  { id: "house", title: "建物の中・別の場所", what: "家・お店・城・洞窟の中へ入れるようにする（部屋のマップを作ってつなぐ）", words: ["家", "部屋", "建物", "城", "洞窟", "塔", "屋敷", "店の中", "学校"], gimmick: "house" },
  { id: "time", title: "時間・昼と夜", what: "時刻を数え、夕方や夜はマップの色を変える。夜だけ開く店・夜だけ出る人も", words: ["夜", "朝", "昼", "夕方", "時間", "一日", "時計", "深夜", "日が暮れ"], go: { section: "map", label: "マップへ（マップ設定の「時間帯・画面の色調」）" } },
  { id: "loop", title: "くり返す・やり直す（タイムループ）", what: "同じ日をくり返しながら、前の周で知ったことを持ち越す", words: ["ループ", "繰り返", "くり返", "やり直", "同じ日", "巻き戻", "周回", "戻る"], go: { section: "rules", label: "ルール・特性へ" }, genres: ["time-loop", "roguelite"] },
  { id: "dungeon", title: "迷宮・毎回変わるダンジョン", what: "部屋と通路のダンジョンを自動で作る。入るたびに形を変えることも", words: ["ダンジョン", "迷宮", "迷路", "毎回変わ", "ローグ", "自動生成", "地下"], go: { section: "map", label: "マップへ（新しいマップ › ダンジョンを自動生成）" }, genres: ["dungeon-rpg", "roguelike"] },
  { id: "vehicle", title: "乗り物", what: "船・馬・飛行船などに乗って、歩けない所を進む", words: ["船", "乗り物", "飛行", "空を飛", "馬", "列車", "電車", "車"], go: { section: "map", label: "マップへ" } },
  // 仕掛け・謎
  { id: "door", title: "鍵のかかった扉", what: "鍵を見つけると開く扉。閉じ込め・脱出の基本", words: ["鍵", "扉", "閉じ込", "密室", "開かない", "開け"], gimmick: "locked-door" },
  { id: "switch", title: "スイッチ・からくり", what: "押すと道が開く・橋がかかる", words: ["スイッチ", "仕掛け", "レバー", "からくり", "装置", "ギミック"], gimmick: "switch-gate" },
  { id: "push", title: "押して動かす物・押しパズル", what: "岩や箱を押して道を作る", words: ["押す", "押して", "岩", "箱", "倉庫番", "動かす"], gimmick: "push-rock", module: "puzzle", genres: ["sokoban"] },
  { id: "mystery", title: "推理・謎解き", what: "手がかりを集めて、犯人や真相を指し示す", words: ["謎", "推理", "犯人", "事件", "手がかり", "探偵", "証拠", "嘘", "真相", "容疑"], module: "deduce", genres: ["mystery", "courtroom"] },
  { id: "escape", title: "部屋を調べる・脱出", what: "部屋のあちこちをクリックして調べ、アイテムを使って抜け出す", words: ["脱出", "調べる", "探索", "クリック", "隠し", "探し物"], module: "room", genres: ["escape-room", "point-and-click"] },
  { id: "quiz", title: "クイズ・なぞなぞ・暗号", what: "答えを選ぶ・打ち込む問題。合言葉や暗号の扉にも", words: ["クイズ", "問題", "なぞなぞ", "暗号", "合言葉", "パスワード", "答えを"], module: "quiz", genres: ["educational", "word"] },
  { id: "logic", title: "ロジックパズル", what: "お絵かきロジック・ライツアウト・数字の配置", words: ["パズル", "ロジック", "数独", "ピクロス"], module: "logic", genres: ["logic"] },
  // 戦い
  { id: "battle", title: "見えている敵・戦闘", what: "近づくと追ってくる敵。ぶつかるとコマンド戦闘", words: ["敵", "モンスター", "戦う", "戦い", "バトル", "ボス", "魔物", "倒す", "退治"], gimmick: "monster", genres: ["jrpg"] },
  { id: "chase", title: "追われる・逃げる（ホラー）", what: "見つかると追ってくる相手から逃げる・隠れる", words: ["怖い", "ホラー", "逃げ", "追われ", "追いかけ", "隠れ", "見つから"], gimmick: "monster", genres: ["survival-horror", "stealth"] },
  { id: "action", title: "アクション", what: "剣で斬る・よける・ジャンプ。戦闘をアクションにも、横スクロールのステージにも", words: ["アクション", "斬", "よける", "避け", "ジャンプ", "横スクロール", "走る"], module: "action", genres: ["action-rpg", "platformer"] },
  { id: "shooter", title: "シューティング・弾幕", what: "戦闘を弾をよけながら撃つ形に", words: ["シューティング", "弾", "撃", "弾幕", "銃"], module: "shooter", genres: ["shmup"] },
  { id: "cards", title: "カードで戦う", what: "デッキからカードを引いて戦う", words: ["カード", "デッキ", "札"], module: "cards", genres: ["deckbuilder"] },
  { id: "tactics", title: "作戦・陣地（シミュレーション）", what: "マス目の上で仲間を動かして戦う", words: ["戦略", "作戦", "陣地", "部隊", "将棋", "ユニット", "軍"], module: "tactics", genres: ["srpg", "turn-strategy"] },
  { id: "defense", title: "守る・防衛", what: "押し寄せる敵から拠点を守る", words: ["守る", "守り", "防衛", "タワー", "襲撃", "籠城"], module: "defense", genres: ["tower-defense"] },
  { id: "rhythm", title: "リズム・音楽", what: "音楽に合わせてボタンを押す。戦闘をリズムにも", words: ["リズム", "音楽に合わせ", "踊", "ダンス", "演奏", "歌", "楽器"], module: "rhythm", genres: ["rhythm", "rhythm-battle"] },
  // 仲間・成長・暮らし
  { id: "companion", title: "仲間", what: "話しかけると仲間になり、一緒に戦う・旅をする", words: ["仲間", "パーティー", "相棒", "一緒に", "旅の", "連れ"], gimmick: "companion" },
  { id: "grow", title: "育てる・予定を立てる", what: "日ごとに行動を選んで能力を伸ばす（修行・畑・ペット・学園生活）", words: ["育て", "育成", "修行", "予定", "スケジュール", "一週間", "毎日", "畑", "農", "ペット", "学園"], module: "planner", genres: ["raising", "farming", "life-sim"] },
  { id: "levelup", title: "成長・スキル", what: "経験値でレベルアップ、スキルボードで技を覚える", words: ["成長", "レベル", "スキル", "強くなる", "覚える"], go: { section: "skills", label: "スキルボードへ" } },
  { id: "shop", title: "お店・お金", what: "お金で買い物・売り物", words: ["店", "買", "売", "商人", "お金", "商売", "通貨", "値段"], gimmick: "shop" },
  { id: "inn", title: "宿屋・休む", what: "泊まって回復", words: ["宿", "休", "泊ま", "眠る", "寝る"], gimmick: "inn" },
  { id: "craft", title: "作る・料理・合成", what: "材料を集めて道具や料理を作る", words: ["作る", "料理", "合成", "調合", "錬金", "クラフト", "レシピ", "材料"], module: "shop", genres: ["crafting", "cooking"] },
  { id: "collect", title: "集める・図鑑", what: "見つけた物・会った敵を図鑑に記録", words: ["集め", "図鑑", "コレクション", "収集", "全部見つけ"], go: { section: "database", label: "敵・アイテム・仲間へ" }, genres: ["monster-collect"] },
  { id: "errand", title: "届ける・お使い", what: "頼まれた物を、誰かのところへ届ける", words: ["届け", "配達", "お使い", "手紙", "荷物", "頼まれ", "郵便", "運ぶ", "依頼"], gimmick: "errand", genres: ["delivery"] },
  { id: "chest", title: "宝箱・拾える物", what: "開けると何かが手に入る", words: ["宝", "拾", "手に入", "見つけ", "アイテム"], gimmick: "chest" },
  { id: "manage", title: "経営・街づくり・工場", what: "建てる・作る・増やす。数字が育っていく遊び", words: ["経営", "街づくり", "町づくり", "工場", "自動化", "発展", "開拓"], module: "factory", genres: ["management", "city-building", "factory"] },
  // 何でも
  { id: "code", title: "ほかにない仕組み（スクリプト）", what: "データで書けないことは、TypeScript のコードを何にでも付けられる（AIに頼んでも）", words: ["独自", "オリジナルの仕組み", "見たことない", "特別なルール", "自由に", "新しい遊び"], go: { section: "scripts", label: "スクリプト（コード）へ" } },
];

export interface PartHit { part: IdeaPart; hits: string[] }
export interface GenreHit { genre: Genre; level: string; hits: string[] }

const norm = (s: string) => s.normalize("NFKC").toLowerCase();

/** Parts whose words appear in the idea, best first. */
export function findParts(text: string): PartHit[] {
  const t = norm(text);
  const out: PartHit[] = [];
  for (const part of IDEA_PARTS) {
    const hits = part.words.filter(w => t.includes(norm(w)));
    if (hits.length) out.push({ part, hits });
  }
  return out.sort((a, b) => b.hits.length - a.hits.length);
}

/** Genres named in the idea (「ローグライク」「脱出ゲーム」…) and genres of the parts found, best first. */
export function findGenres(text: string, parts = findParts(text)): GenreHit[] {
  const t = norm(text);
  const scores = new Map<string, Set<string>>();
  const add = (id: string, why: string) => { if (!scores.has(id)) scores.set(id, new Set()); scores.get(id)!.add(why); };
  for (const g of GENRES) {
    // name tokens: "恋愛ADV・恋愛シミュ" → 恋愛ADV, 恋愛シミュ; "（…）" removed
    const tokens = g.name.replace(/[（(][^）)]*[）)]/g, "").split(/[・/／]/).map(x => norm(x.trim())).filter(x => x.length >= 2);
    for (const tok of tokens) if (t.includes(tok)) add(g.id, tok);
  }
  for (const { part, hits } of parts) for (const id of part.genres ?? []) add(id, hits[0]!);
  return [...scores].map(([id, hits]) => ({ genre: GENRES.find(g => g.id === id)!, level: LEVEL_LABEL[GENRES.find(g => g.id === id)!.level], hits: [...hits] }))
    .filter(x => x.genre).sort((a, b) => b.hits.length - a.hits.length);
}

/** When nothing matched yet: the basics most games start from. */
export const STARTER_PARTS = ["talk", "house", "chest", "battle", "ending"].map(id => IDEA_PARTS.find(p => p.id === id)!);

/** Text for a chat AI: build this part of the idea with the genre recipe (the studio itself calls no AI). */
export function genreRequest(genre: Genre, idea: string): string {
  return `RPGシステム工房で作っているゲームの発想です。発想の核を変えずに、ジャンル地図の「${genre.name}」の作り方を参考に、この発想を遊べる形にする方法を提案してください。決めるのは私です。選択肢があるときは選べる形で示してください。\n\n作り方（ジャンル地図）: ${genre.recipe}${genre.modules.length ? `\n使うモジュール: ${genre.modules.join("・")}` : ""}\n\n発想:\n${idea.trim() || "（まだ書いていません）"}`;
}
