import { useMemo, useState } from "react";
import { ClipboardCopy, MessagesSquare, Plus, Trash2, CheckCircle2, FileText } from "lucide-react";
import {
  cardPack, directPack, LINK_KINDS, planPack, readTodo, SCRIPT_TEMPLATE, SPEC_TEMPLATE,
  statusLabel, TODO_FILE, TodoCardSchema, writeTodo, type TodoCard,
} from "@rpg/schema";
import { checkProposal, takeProposal, type CheckedProposal } from "../lib/proposal";
import type { ProjectStore } from "../lib/useProject";
import AskAiBox from "./AskAiBox";
import ProposalResult from "./ProposalResult";
import PanelIntro from "./PanelIntro";

/**
 * チャットで作る: ChatGPT などファイルを触れないAIと作るための画面。
 * カードあり・なしの依頼文をコピー → AIの返事を貼る → 工房が検証と自動テスト → 取り込む／直してほしい点をコピー。
 */
export default function ChatPanel({ store }: { store: ProjectStore }) {
  const { bundle, error } = useMemo(() => readTodo(store.texts), [store.texts]);
  const [copied, setCopied] = useState("");
  const [answer, setAnswer] = useState("");
  const [directRequest, setDirectRequest] = useState("");
  const [referenceFiles, setReferenceFiles] = useState<string[]>(() => store.texts["IDEA.md"] ? ["IDEA.md"] : []);
  const [checked, setChecked] = useState<CheckedProposal | null>(null);
  const [draft, setDraft] = useState({ id: "", title: "", goal: "", links: "", test: "", check: "" });

  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(""), 1600); }
    catch { store.log("warn", "クリップボードに書けませんでした。ブラウザの許可を確認してください"); }
  };
  const saveCards = (cards: TodoCard[]) => store.setFileText(TODO_FILE, writeTodo({ formatVersion: 1, cards }));

  const addCard = () => {
    const card = TodoCardSchema.safeParse({
      id: draft.id.trim(), title: draft.title.trim(), goal: draft.goal.trim(),
      links: draft.links.split(/[,\s、]+/).map(s => s.trim()).filter(Boolean),
      ...(draft.test || draft.check ? { doneWhen: { ...(draft.test ? { test: `tests/${draft.test.trim().replace(/(\.scenario)?\.json$/, "")}.scenario.json` } : {}), ...(draft.check ? { check: draft.check.trim() } : {}) } } : {}),
    });
    if (!card.success) { store.log("error", `作業カード: ${card.error.issues.map(i => `${i.path.join(".") || "全体"} ${i.message}`).join(" / ")}`); return; }
    if (bundle.cards.some(c => c.id === card.data.id)) { store.log("error", `作業カード '${card.data.id}' は既にあります`); return; }
    saveCards([...bundle.cards, card.data]);
    setDraft({ id: "", title: "", goal: "", links: "", test: "", check: "" });
  };

  const check = () => setChecked(checkProposal(store, answer));
  const take = () => {
    if (!checked) return;
    takeProposal(store, checked, "チャットの変更案");
    setChecked(null); setAnswer("");
  };

  const docs = (["IDEA.md", "SCRIPT.md", "SPEC.md"] as const).map(f => ({ file: f, has: store.texts[f] !== undefined }));
  const selectedReferenceFiles = referenceFiles.filter(file => store.texts[file] !== undefined);
  const availableReferenceFiles = Object.keys(store.texts).filter(file =>
    /\.(?:md|mdx|txt|csv|ya?ml|json|ts|tsx|js|mjs|html|css|xml|toml|ini)$/i.test(file) &&
    !["IDEA.md", "SCRIPT.md", "SPEC.md", "todo.json"].includes(file) &&
    !/(^|\/)(?:node_modules|dist|vendor|assets)(?:\/|$)/i.test(file)
  ).sort((a, b) => a.localeCompare(b, "ja"));
  const done = bundle.cards.filter(c => c.status === "done").length;

  return <div className="panel-page chat-panel">
    <h2><MessagesSquare size={18} /> チャットで作る（ChatGPT など）</h2>
    <PanelIntro>ファイルを触れないチャットのAIと作るための画面です。工房がAIの代わりに「必要なデータを集めて渡す」「返事を検証・自動テストする」「直してほしい点を文章にする」を行います。
      <br />制作の現在地も進め方も自由です。作業の順序・粒度・AIとのやり取り方の希望に合わせ、方法を混ぜたり途中で変えたりできます。依頼文コピーはカードあり・なしを選べます。変更案をこの画面へ取り込む場合は <code>rpg-change</code> 形式が必要ですが、カードIDはなくても構いません。
      <br />目安: <b>短編（〜30分）はチャットで作れます</b>。<b>長編や独自の遊び方・コードが必要な作品は、CodexやClaude Code</b> のようにファイルを直接扱えるAIを使ってください。この画面は定型データの変更用です。表せない発想を既存のRPG要素に置き換えず、プロジェクトZIPをローカルで開いて拡張してください。台本・仕様書などを使うか、どの形式で作るかは自由です。</PanelIntro>

    <section>
      <h3>画面ごとに頼む（スキルボード・ルール・敵・アイテム・会話・マップ・全体設定）</h3>
      <p className="muted small">その画面のデータの形と今の内容が入った依頼文を作ります。各画面の上にある「AIで作る」と同じものです。成長・図鑑・実績・ゲームオーバー画面などの「ゲーム全体の設定」もここから頼めます。</p>
      <AskAiBox store={store} focus="settings" choose defaultOpen />
    </section>

    <section>
      <h3>参考資料の状態（任意）</h3>
      <div className="row">
        {docs.map(d => <span key={d.file} className={`tag ${d.has ? "ok" : ""}`}>{d.has ? <CheckCircle2 size={12} /> : <FileText size={12} />} {d.file}{d.has ? "" : "（なし）"}</span>)}
      </div>
      <p className="muted small">発想メモや資料がなくても始められます。既存ファイルを使う場合も、今回必要なものだけ選べます（IDEA.md は「発想」画面、ほかは「データ」画面で開けます）。</p>
      <details>
        <summary>台本・仕様書のひな形を作りたい場合</summary>
        <div className="row">
          {!docs[1]!.has && <button onClick={() => store.setFileText("SCRIPT.md", SCRIPT_TEMPLATE)}><Plus size={13} /> 台本のひな形を作る</button>}
          {!docs[2]!.has && <button onClick={() => store.setFileText("SPEC.md", SPEC_TEMPLATE)}><Plus size={13} /> 仕様書のひな形を作る</button>}
          {docs[1]!.has && docs[2]!.has && <p className="muted small">台本と仕様書があります。既存の資料を使うかは依頼ごとに選べます。</p>}
        </div>
      </details>
    </section>

    <section>
      <h3>今回の依頼</h3>
      <p className="muted small">相談・案出し・特定の場面からの作業など、今回やりたいことをそのまま書いてください。カードを作らなくても使えます。既存データの変更は、分かれば対象ID（例: dialogue:elder）も書くと現在の内容を添えられます。</p>
      <textarea className="chat-answer" rows={4} value={directRequest} placeholder="今回頼みたいこと、作り方や相談の希望を書く" onChange={e => setDirectRequest(e.target.value)} />
      <details>
        <summary>この依頼で参照する資料を選ぶ（任意）</summary>
        <p className="muted small">IDEA.md だけ初期選択されます。ほかの標準資料や任意の資料・既存コードは必要なものだけ選べます。長い資料は一部を省略します。選んだ内容は依頼文に入り、変更対象ではなく参考資料として扱われます。</p>
        <div className="chat-context-list">
          {docs.map(({ file, has }) => {
            const selected = selectedReferenceFiles.includes(file);
            return <label key={file} className="chat-context-item"><input type="checkbox" checked={selected} disabled={!has} onChange={event => setReferenceFiles(current => event.target.checked ? [...current, file] : current.filter(path => path !== file))} /><code>{file}</code>{!has && <span className="muted">（なし）</span>}</label>;
          })}
          {availableReferenceFiles.map(file => {
            const selected = selectedReferenceFiles.includes(file);
            return <label key={file} className="chat-context-item"><input type="checkbox" checked={selected} onChange={event => setReferenceFiles(current => event.target.checked ? [...current, file] : current.filter(path => path !== file))} /><code>{file}</code></label>;
          })}
        </div>
        {!availableReferenceFiles.length && <p className="muted small">追加できる資料ファイルはありません。</p>}
      </details>
      <div className="row"><button className="primary" disabled={!directRequest.trim()} onClick={() => void copy("direct", directPack(store.texts, directRequest, selectedReferenceFiles))}><ClipboardCopy size={13} /> {copied === "direct" ? "コピーしました" : "直接依頼文をコピー"}</button><span className="muted small">参考資料 {selectedReferenceFiles.length}件</span></div>
      <details>
        <summary>作業カードを使いたい場合（任意）</summary>
        {error && <p className="error-text">{error}</p>}
        <p className="muted small">複数の作業を整理したいときに使えます。希望する順序や大きさに合わせ、必要なカードだけを作ります。</p>
        <div className="row"><button onClick={() => void copy("plan", planPack(store.texts))}><ClipboardCopy size={13} /> {copied === "plan" ? "コピーしました" : "カードを作ってもらう依頼文をコピー"}</button></div>
        <details>
          <summary>自分でカードを足す</summary>
          <div className="form-grid">
            <label>ID<input value={draft.id} placeholder="entry-scene" onChange={e => setDraft({ ...draft, id: e.target.value })} /></label>
            <label>名前<input value={draft.title} placeholder="今回進めたいところ" onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
            <label>やりたいこと<textarea rows={2} value={draft.goal} onChange={e => setDraft({ ...draft, goal: e.target.value })} /></label>
            <label>ひも付け<input value={draft.links} placeholder="対象データがあれば種類:ID（空欄でも可）" onChange={e => setDraft({ ...draft, links: e.target.value })} /></label>
            <label>自動テスト名<input value={draft.test} placeholder="entry-scene（tests/entry-scene.scenario.json）" onChange={e => setDraft({ ...draft, test: e.target.value })} /></label>
            <label>人が確かめること<input value={draft.check} onChange={e => setDraft({ ...draft, check: e.target.value })} /></label>
          </div>
          <p className="muted small">ひも付けは任意です。定型データを使わない独自の仕組みは無理に当てはめず、ローカルAIで実装方法を相談してください。種類: {Object.entries(LINK_KINDS).map(([k, v]) => `${k}（${v}）`).join("、")}</p>
          <button onClick={addCard}><Plus size={13} /> カードを足す</button>
        </details>
      </details>
      {bundle.cards.length > 0 && <details open>
        <summary>保存済みの作業カード（{done}/{bundle.cards.length}枚できた）</summary>
        <ol className="chat-cards">
          {bundle.cards.map(card => <li key={card.id} className={`chat-card status-${card.status}`}>
            <div className="row">
              <select value={card.status} aria-label="状態" onChange={e => saveCards(bundle.cards.map(c => c.id === card.id ? { ...c, status: e.target.value as TodoCard["status"] } : c))}>
                {(["todo", "doing", "done"] as const).map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}
              </select>
              <b>{card.title}</b> <code>{card.id}</code>
              <button onClick={() => void copy(card.id, cardPack(store.texts, card.id))}><ClipboardCopy size={13} /> {copied === card.id ? "コピーしました" : "依頼文をコピー"}</button>
              <button className="icon-button" title="カードを消す" onClick={() => { if (window.confirm(`作業カード「${card.title}」を消しますか？`)) saveCards(bundle.cards.filter(c => c.id !== card.id)); }}><Trash2 size={13} /></button>
            </div>
            {card.goal && <div className="muted small">{card.goal}</div>}
            {card.links.length > 0 && <div className="small">ひも付け: {card.links.map(l => <code key={l}>{l}</code>)}</div>}
            {card.doneWhen && <div className="small">確かめ方: {card.doneWhen.test ?? ""}{card.doneWhen.test && card.doneWhen.check ? " / " : ""}{card.doneWhen.check ?? ""}</div>}
            {card.notes && <div className="small">メモ: {card.notes}</div>}
          </li>)}
        </ol>
      </details>}
    </section>

    <section>
      <h3>AIの返事を取り込む場合</h3>
      <textarea className="chat-answer" rows={8} value={answer} placeholder="AIの返事をまるごと貼り付けてください。貼ると自動で確かめます（```rpg-change のブロックを工房が探します）" onChange={e => { setAnswer(e.target.value); setChecked(null); }}
        onPaste={e => { const el = e.currentTarget; window.setTimeout(() => { if (el.value.trim()) setChecked(checkProposal(store, el.value)); }, 0); }} />
      <div className="row"><button className="primary" disabled={!answer.trim()} onClick={check}>確かめる（検証と自動テスト）</button></div>
      {checked && <ProposalResult key={answer} store={store} checked={checked} onTake={take} copy={(k, t) => void copy(k, t)} copied={copied} />}
    </section>
  </div>;
}
