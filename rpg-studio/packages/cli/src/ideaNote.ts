/**
 * 発想ノート: IDEA.md を、はじめての人にも分かる入力欄（ひとことで・遊ぶ人がすること・楽しいところ…）で読み書きする。
 * - 見出しで欄を見分ける。CLI の発想シート（IDEA_TEMPLATE）の見出しも対応する欄に読む
 * - 対応する欄のない見出しは、中身があれば消さずにそのまま残す（AIや作り手が足した見出し）
 * - テンプレートの説明文（「（一言だけでも…）」など）は空欄として扱う
 * 純粋関数（ブラウザでも CLI でも使う）。
 */
import { IDEA_TEMPLATE } from "./idea-template";

export const IDEA_FIELDS = [
  { key: "oneLine", heading: "ひとことで言うと", label: "ひとことで言うと、どんなゲーム？", placeholder: "例: 夜だけ開く郵便局で、町の人に手紙を届ける", rows: 2, aliases: ["発想・今回やりたいこと", "発想"] },
  { key: "play", heading: "遊ぶ人がすること", label: "遊ぶ人は何をする？", placeholder: "例: 町を歩いて手紙を届ける。宛先が書いていない手紙は、中身から相手を推理する", rows: 3, aliases: ["プレイヤーができること"] },
  { key: "fun", heading: "いちばん楽しいところ", label: "いちばん楽しいところ（ここだけは守りたい所）", placeholder: "例: 手紙を読んで「この人だ！」と気づく瞬間", rows: 2, aliases: ["この発想の核", "常識から外れているところ"] },
  { key: "world", heading: "舞台・世界", label: "舞台・世界（どんな場所？ ふしぎな決まりは？）", placeholder: "例: 霧の出る港町。夜のあいだだけ、亡くなった人にも手紙が届く", rows: 3, aliases: ["世界のルール", "舞台"] },
  { key: "people", heading: "主人公・登場人物", label: "主人公・登場人物", placeholder: "例: 新米の郵便屋。無口な灯台守。毎晩手紙を出しに来る少女", rows: 3, aliases: ["登場人物", "主人公"] },
  { key: "start", heading: "はじまり", label: "はじまりの場面", placeholder: "例: 初出勤の夜。局長が一通の宛名のない手紙を渡す", rows: 2, aliases: ["物語・ゲーム内の開始地点"] },
  { key: "end", heading: "終わり方", label: "終わり方（まだ決めなくてOK）", placeholder: "例: 最後の手紙を届けると朝が来る。届けた手紙の数で結末が変わる", rows: 2, aliases: ["勝ち・負け・終わり方"] },
  { key: "feel", heading: "雰囲気・遊んだ人に残したい気持ち", label: "雰囲気・遊んだ人に残したい気持ち", placeholder: "例: しんみり、あたたかい。遊び終わったあと誰かに手紙を書きたくなる", rows: 2, aliases: ["遊んだ人に残したい体験・感情", "雰囲気"] },
] as const;
export type IdeaFieldKey = (typeof IDEA_FIELDS)[number]["key"];
export const MEMO_HEADING = "ほかのメモ";
const EMPTY_HINT = "（まだ何も書いていません。思いついたことを、ひとことだけでも）";

export interface IdeaNote {
  fields: Partial<Record<IdeaFieldKey, string>>;
  /** Free text: the 「ほかのメモ」 section and anything written above the first heading. */
  memo: string;
  /** Sections without a field of their own, kept as written (heading without "## "). */
  others: Array<{ heading: string; body: string }>;
}

/** "発想・今回やりたいこと（任意・自由記述）" → "発想・今回やりたいこと". */
const bareHeading = (h: string) => h.replace(/[（(][^）)]*[）)]\s*$/u, "").trim();

let boilerplate: Set<string> | null = null;
/** Lines of the CLI template that are hints, not content (they count as empty). */
function templateLines(): Set<string> {
  if (!boilerplate) {
    boilerplate = new Set(IDEA_TEMPLATE("x").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#")));
    boilerplate.add("-");
    boilerplate.add(EMPTY_HINT);
  }
  return boilerplate;
}
const clean = (body: string) => body.split("\n").filter(l => !templateLines().has(l.trim())).join("\n").replace(/^\s*\n+|\n+\s*$/g, "").trim();

const fieldFor = (heading: string): IdeaFieldKey | undefined => {
  const h = bareHeading(heading);
  return IDEA_FIELDS.find(f => f.heading === h || (f.aliases as readonly string[]).includes(h))?.key;
};

export function parseIdea(text: string): IdeaNote {
  const note: IdeaNote = { fields: {}, memo: "", others: [] };
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const sections: Array<{ heading: string | null; body: string[] }> = [{ heading: null, body: [] }];
  for (const line of lines) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (m) sections.push({ heading: m[1]!, body: [] });
    else if (/^#\s/.test(line) && sections.length === 1) continue; // the title line
    else sections[sections.length - 1]!.body.push(line);
  }
  const memo: string[] = [];
  for (const s of sections) {
    const body = clean(s.body.join("\n"));
    if (s.heading === null) { if (body) memo.push(body); continue; }
    if (bareHeading(s.heading) === MEMO_HEADING) { if (body) memo.push(body); continue; }
    const key = fieldFor(s.heading);
    if (key) { if (body) note.fields[key] = note.fields[key] ? `${note.fields[key]}\n\n${body}` : body; continue; }
    if (body) note.others.push({ heading: s.heading, body });
  }
  note.memo = memo.join("\n\n");
  return note;
}

export function serializeIdea(note: IdeaNote, title: string): string {
  const out = [`# 発想ノート — ${title}`, ""];
  for (const f of IDEA_FIELDS) {
    const v = note.fields[f.key]?.trim();
    if (v) out.push(`## ${f.heading}`, "", v, "");
  }
  for (const o of note.others) if (o.body.trim()) out.push(`## ${o.heading}`, "", o.body.trim(), "");
  if (note.memo.trim()) out.push(`## ${MEMO_HEADING}`, "", note.memo.trim(), "");
  if (out.length === 2) out.push(EMPTY_HINT, "");
  return out.join("\n");
}

/** All the words of the note in one string (for finding parts that fit the idea). */
export const ideaText = (note: IdeaNote) => [...Object.values(note.fields), note.memo, ...note.others.map(o => `${o.heading}\n${o.body}`)].filter(Boolean).join("\n");

/** True when nothing has been written yet. */
export const ideaIsEmpty = (note: IdeaNote) => !ideaText(note).trim();
