import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCopy, Dices, FlaskConical, Lightbulb, Loader2, Puzzle, CheckCircle2, XCircle, RefreshCw, Gift, ArrowRight, FileText, Wand2 } from "lucide-react";
import { GIMMICKS, type GameContent } from "@rpg/schema";
import { MODULES } from "../../../packages/modules/src/index";
import { IDEA_FIELDS, ideaIsEmpty, ideaText, parseIdea, serializeIdea, type IdeaFieldKey, type IdeaNote } from "../../../packages/cli/src/ideaNote";
import { findGenres, findParts, genreRequest, STARTER_PARTS, type IdeaPart } from "../../../packages/cli/src/ideaParts";
import type { TestResponse } from "../../../packages/local-server/src/protocol";
import type { ProjectStore } from "../lib/useProject";
import { requestGimmick } from "./MapEditor";

interface Props { store: ProjectStore; content: GameContent | null; onGo: (section: string) => void }

export const SEED_BANKS = {
  setting: ["離島の灯台村", "夜だけ開く学園寮", "月面の小さな移民船", "雨に沈みかけた商店街", "夢を売買する市場", "地下に広がる植物都市", "巨大列車が巡る荒野", "毎朝地形が変わる森"],
  rule: ["眠るたび一日戻るが、誰かの記憶が消える", "嘘をつくと地図に道が生える", "名前を呼ぶと相手の能力を一時借りられる", "約束した言葉が現実のルールになる", "戦闘に負けるたび敵と仲良くなる", "使った時間が通貨として減っていく", "明かりの範囲だけ世界が存在する", "物を置くと、その物の思い出も置かれる"],
  goal: ["失われた季節を取り戻す", "町に残る噂の正体を確かめる", "出航前に全員の秘密をつなぐ", "旅する門を閉じるか開くか決める", "帰れない人物の帰路を作る", "最後の祭りを成功させる", "主人公の名前を取り返す", "村の未来を複数の候補から選ぶ"],
} as const;
type SeedKey = keyof typeof SEED_BANKS;
type SeedOptions = Record<SeedKey, string[]>;
const SEED_TITLES: Record<SeedKey, string> = { setting: "舞台", rule: "ふしぎな決まり", goal: "目的" };
function drawSeeds(): SeedOptions {
  return Object.fromEntries(Object.entries(SEED_BANKS).map(([key, values]) => {
    const pool = [...values];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
    return [key, pool.slice(0, 3)];
  })) as SeedOptions;
}
const MOODS = ["ほのぼの", "あたたかい", "切ない", "ふしぎ", "怖い", "熱い", "笑える", "静か", "にぎやか", "さわやか", "重厚"];

/**
 * 発想ノート: 思いついたことを入力欄に書く（IDEA.md に保存。AIも読む）。書いた言葉から「この発想に使える部品」
 * （しかけ箱・モジュール・画面・ジャンル地図）を見つけて、そこへすぐ行けるようにする。決めるのは作り手。
 */
export default function IdeaPanel({ store, content, onGo }: Props) {
  const raw = store.texts["IDEA.md"];
  const title = content?.project.title ?? "わたしのゲーム";
  const [note, setNote] = useState<IdeaNote>(() => parseIdea(raw ?? ""));
  const [mode, setMode] = useState<"form" | "text">("form");
  const [textDraft, setTextDraft] = useState(raw ?? "");
  const written = useRef<string | undefined>(raw);
  const timer = useRef(0);
  const [copied, setCopied] = useState("");

  // The file changed elsewhere (text mode, the data screen, an AI): read it again.
  useEffect(() => {
    if (raw === written.current) return;
    written.current = raw;
    setNote(parseIdea(raw ?? ""));
    setTextDraft(raw ?? "");
  }, [raw]);
  const save = (next: IdeaNote) => {
    setNote(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { const text = serializeIdea(next, title); written.current = text; store.setFileText("IDEA.md", text); }, 500);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const setField = (key: IdeaFieldKey, value: string) => save({ ...note, fields: { ...note.fields, [key]: value } });

  const words = ideaText(note);
  const parts = useMemo(() => findParts(words), [words]);
  const genres = useMemo(() => findGenres(words, parts).slice(0, 6), [words, parts]);
  const enabled = new Set(Object.keys(content?.project.modules ?? {}));
  const toggleModule = (id: string) => store.updateJson<{ modules?: Record<string, unknown> }>("project.json", p => {
    const modules = { ...(p.modules ?? {}) };
    if (id in modules) delete modules[id]; else modules[id] = {};
    p.modules = modules;
  });
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(c => (c === key ? "" : c)), 1500); }
    catch { window.prompt("コピーできませんでした。下の文を選んでコピーしてください", text); }
  };

  const [seedOptions, setSeedOptions] = useState<SeedOptions>(drawSeeds);
  const [seed, setSeed] = useState<Record<SeedKey, string>>({ setting: "", rule: "", goal: "" });
  const applySeeds = () => {
    const world = [note.fields.world, `${seed.setting}。この世界では、${seed.rule}。`].filter(Boolean).join("\n");
    save({ ...note, fields: { ...note.fields, world, oneLine: note.fields.oneLine || seed.goal } });
    setSeed({ setting: "", rule: "", goal: "" });
  };

  const partCard = (part: IdeaPart, hits: string[] = []) => {
    const gimmick = part.gimmick ? GIMMICKS.find(g => g.id === part.gimmick) : undefined;
    return <li key={part.id} className="idea-part">
      <div><b>{part.title}</b>{hits.length > 0 && <span className="muted small">（「{hits.slice(0, 3).join("」「")}」から）</span>}</div>
      <div className="small">{part.what}</div>
      <div className="row">
        {gimmick && content && <button className="button primary" onClick={() => { requestGimmick(gimmick.id); onGo("map"); }}><Gift size={13} /> マップに置いてみる（{gimmick.label}）</button>}
        {part.module && MODULES[part.module] && (enabled.has(part.module)
          ? <span className="badge ok">モジュール「{MODULES[part.module]!.title}」を使っています</span>
          : <button className="button" onClick={() => toggleModule(part.module!)}><Puzzle size={13} /> モジュール「{MODULES[part.module]!.title}」を使う</button>)}
        {part.go && <button className="button" onClick={() => onGo(part.go!.section)}><ArrowRight size={13} /> {part.go.label}</button>}
      </div>
    </li>;
  };

  return <div className="checks-panel idea-panel">
    <section className="card idea-note">
      <header><Lightbulb size={15} /><h3>発想ノート</h3><span className="spacer" />
        <div className="chips" role="tablist">
          <button role="tab" aria-selected={mode === "form"} className={`chip ${mode === "form" ? "is-on" : ""}`} onClick={() => setMode("form")}>入力欄で書く</button>
          <button role="tab" aria-selected={mode === "text"} className={`chip ${mode === "text" ? "is-on" : ""}`} onClick={() => { setTextDraft(raw ?? serializeIdea(note, title)); setMode("text"); }}><FileText size={11} /> テキストで書く</button>
        </div>
      </header>
      <p className="muted small">思いついた順に、書けるところだけで大丈夫です。あとから何度でも変えられます。ここに書いたこと（IDEA.md）は、チャットのAIや手元のAIも読み、発想を勝手に変えないように扱います。</p>
      {mode === "form" ? <div className="idea-fields">
        {IDEA_FIELDS.map(f => <label key={f.key} className={`idea-field ${f.key === "oneLine" ? "is-main" : ""}`}>
          <span className="field-label">{f.label}</span>
          <textarea rows={f.rows} value={note.fields[f.key] ?? ""} placeholder={f.placeholder} onChange={e => setField(f.key, e.target.value)} />
          {f.key === "feel" && <div className="chips">{MOODS.map(m => <button key={m} className="chip" onClick={() => setField("feel", [note.fields.feel, m].filter(Boolean).join("・"))}>{m}</button>)}</div>}
        </label>)}
        <label className="idea-field"><span className="field-label">ほかのメモ（何でも）</span>
          <textarea rows={3} value={note.memo} placeholder="例: 音楽は静かなピアノ。最後に雨がやむ場面を入れたい" onChange={e => save({ ...note, memo: e.target.value })} />
        </label>
        {note.others.length > 0 && <div className="idea-others">
          <span className="field-label">ほかの見出し（テキストで書いたもの・AIが足したもの。消さずに残しています）</span>
          <ul className="small">{note.others.map(o => <li key={o.heading}><b>{o.heading}</b>: {o.body.length > 80 ? `${o.body.slice(0, 80)}…` : o.body}</li>)}</ul>
        </div>}
      </div> : <>
        <textarea className="idea-text" value={textDraft} onChange={e => setTextDraft(e.target.value)} spellCheck={false} rows={22} />
        <div className="row"><button className="button primary" disabled={textDraft === (raw ?? "")} onClick={() => { written.current = undefined; store.setFileText("IDEA.md", textDraft); }}>保存</button><span className="muted small">見出し（## …）は自由に足せます。入力欄に対応しない見出しも消えません。</span></div>
      </>}
    </section>

    <section className="card idea-parts">
      <header><Wand2 size={15} /><h3>{ideaIsEmpty(note) ? "まずはこんな部品から" : "この発想に使える部品"}</h3></header>
      <p className="muted small">{ideaIsEmpty(note)
        ? "発想ノートに書くと、その言葉に合う部品をここに出します（「届ける」「夜」「謎」「育てる」など）。"
        : "書いた言葉から見つけた部品です。使うかどうかは自由です。発想を部品に合わせて削る必要はありません。ない部品は、スクリプト（コード）やAIで作れます。"}</p>
      <ul className="idea-part-list">{(parts.length ? parts.map(h => partCard(h.part, h.hits)) : STARTER_PARTS.map(p => partCard(p)))}</ul>
      {!ideaIsEmpty(note) && parts.length === 0 && <p className="small">ぴったりの部品が見つかりませんでした。それは「まだ誰も作っていない遊び」かもしれません。下の「ジャンル地図」や、チャットのAIと一緒に仕組みから作れます（「チャットで作る」）。</p>}
      {genres.length > 0 && <>
        <h4 className="sub">近いジャンルの作り方（ジャンル地図）</h4>
        <ul className="idea-genres">{genres.map(({ genre, level, hits }) => <li key={genre.id}>
          <div><b>{genre.name}</b> <span className="tag">{level}</span> <span className="muted small">（「{hits.slice(0, 2).join("」「")}」から）</span></div>
          <details><summary className="small">作り方（くわしい人・AI向け）</summary><p className="small mono-ish">{genre.recipe}</p></details>
          <button className="button tiny" onClick={() => void copy(genre.id, genreRequest(genre, words))}><ClipboardCopy size={11} /> {copied === genre.id ? "コピーしました" : "チャットのAIに相談する文をコピー"}</button>
        </li>)}</ul>
      </>}
    </section>

    <section className="card idea-seed-card">
      <header><Dices size={15} /><h3>思いつかないときは: 発想ガチャ</h3><span className="spacer" /><button className="button" onClick={() => { setSeedOptions(drawSeeds()); setSeed({ setting: "", rule: "", goal: "" }); }}><RefreshCw size={13} /> 引き直す</button></header>
      <p className="muted small">舞台・ふしぎな決まり・目的を1つずつ選ぶと、発想ノートに書き足します（いま書いてあることは消しません）。</p>
      <div className="idea-seed-groups">{(Object.keys(SEED_TITLES) as SeedKey[]).map(key => <fieldset key={key} className="idea-seed-group">
        <legend>{SEED_TITLES[key]}</legend>
        {seedOptions[key].map(option => <button key={option} className={`idea-seed-option ${seed[key] === option ? "is-selected" : ""}`} aria-pressed={seed[key] === option} onClick={() => setSeed({ ...seed, [key]: option })}>{option}</button>)}
      </fieldset>)}</div>
      <div className="row"><button className="button primary" disabled={!seed.setting || !seed.rule || !seed.goal} onClick={applySeeds}><Lightbulb size={13} /> 発想ノートに書き足す</button></div>
    </section>

    {content && <AdvancedIdea store={store} content={content} enabled={enabled} toggle={toggleModule} />}
  </div>;
}

/** For people who want more: every genre module, tests that prove the idea works, shared mods. */
function AdvancedIdea({ store, content, enabled, toggle }: { store: ProjectStore; content: GameContent; enabled: Set<string>; toggle: (id: string) => void }) {
  const [tests, setTests] = useState<TestResponse | null>(null);
  const [running, setRunning] = useState(false);
  const scenarios = useMemo(() => Object.entries(store.texts).filter(([p]) => p.startsWith("tests/") && p.endsWith(".scenario.json")).map(([path, text]) => {
    try { const j = JSON.parse(text) as { name?: string; steps?: unknown[] }; return { path, name: j.name ?? path, steps: j.steps?.length ?? 0 }; } catch { return { path, name: `${path}（JSONが壊れています）`, steps: 0 }; }
  }), [store.texts]);
  const mods = useMemo(() => { try { return JSON.parse(store.texts["mods.json"] ?? "{}") as Record<string, { version: string; author: string; license: string; addedAt: string }>; } catch { return {}; } }, [store.texts]);
  const runTests = async () => {
    if (!store.source.runTests) return;
    setRunning(true);
    try { setTests(await store.source.runTests()); } finally { setRunning(false); }
  };
  return <details className="card idea-advanced">
    <summary><b>くわしい人向け</b> <span className="muted small">全部のジャンルモジュール（{enabled.size}/{Object.keys(MODULES).length} 使用中）・発想を確かめるテスト・取り込んだ mod</span></summary>
    <h4 className="sub"><Puzzle size={12} /> ジャンルモジュール</h4>
    <p className="muted small">使うモジュールは、場面（startScene）や敵の戦い方（battle.mode）として呼べます。全体は docs/genre-modules.md、ジャンルごとの作り方は docs/genre-atlas.md。</p>
    <div className="module-list">{Object.entries(MODULES).map(([id, info]) => <label key={id} className={`module-item ${enabled.has(id) ? "is-on" : ""}`}>
      <input type="checkbox" checked={enabled.has(id)} onChange={() => toggle(id)} />
      <span><b>{info.title}</b> <code>{id}</code><span className="muted small"> {info.genre}</span><br /><span className="small">{info.description}</span><br /><code className="small wrap">{info.usage}</code></span>
    </label>)}</div>
    <h4 className="sub"><FlaskConical size={12} /> 発想を確かめるテスト</h4>
    <p className="muted small">発想の核ごとに、自動プレイテスト（tests/*.scenario.json）で「本当にそう動く」ことを確かめられます。「試遊」の「録画してテストを作る」でも作れます。</p>
    {!scenarios.length && <p className="muted small">まだテストがありません。</p>}
    <ul className="idea-tests">{scenarios.map(s => {
      const r = tests?.results.find(x => x.file.endsWith(s.path.replace(/^tests\//, "")));
      return <li key={s.path}>{r ? (r.ok ? <CheckCircle2 size={13} className="text-green" /> : <XCircle size={13} className="text-error" />) : <span className="dot" />}<span>{s.name}</span><span className="muted small">{s.steps}手順</span></li>;
    })}</ul>
    {store.source.runTests ? <button className="button" onClick={() => void runTests()} disabled={running}>{running ? <Loader2 size={14} className="spin" /> : <FlaskConical size={14} />} テストを実行</button>
      : <p className="muted small">テストの実行は <code>pnpm studio</code>（ローカル接続）で使えます。</p>}
    <h4 className="sub"><Puzzle size={12} /> 取り込んだ mod</h4>
    {Object.keys(mods).length ? <ul className="idea-tests">{Object.entries(mods).map(([id, m]) => <li key={id}><b>{id}</b><span>{m.version}</span><span className="muted small">{m.author}・{m.license}・{m.addedAt}</span></li>)}</ul>
      : <p className="muted small">まだありません。リポジトリの mods/ にある仕組みは <code>pnpm rpg mod add &lt;id&gt; --project …</code> で取り込めます（出どころは mods.json に残ります）。</p>}
    <p className="muted small">{content.project.title} の発想ノートは IDEA.md です。</p>
  </details>;
}
