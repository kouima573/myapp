import { useCallback, useEffect, useState } from "react";
import { History as HistoryIcon, RefreshCw, RotateCcw } from "lucide-react";
import type { HistoryEntryView } from "../../../packages/local-server/src/protocol";
import { summarizeChange } from "../../../packages/local-server/src/summary";
import type { PreviewSource, ProjectSource } from "../lib/source";
import { deleteSnapshot, listSnapshots, SNAPSHOT_LIMIT, type BrowserSnapshot } from "../lib/browserProjects";
import { snapshotNow } from "../lib/backup";
import { fileWord, type ProjectStore } from "../lib/useProject";

const SOURCE_LABEL: Record<HistoryEntryView["source"], string> = { studio: "工房で保存", outside: "外部（AI・エディター）", restore: "履歴から復元" };

/** Save history (roadmap 016): every change to a project file, with a plain-language summary (007) and one-click restore. */
export default function HistoryPanel({ store, source }: { store: ProjectStore; source: ProjectSource }) {
  const [file, setFile] = useState("");
  const [entries, setEntries] = useState<HistoryEntryView[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [preview, setPreview] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!source.history) return;
    try { setEntries(await source.history(file || undefined)); } catch (error) { store.log("error", `履歴を読めません: ${error instanceof Error ? error.message : String(error)}`); }
  }, [source, file, store]);
  useEffect(() => { void refresh(); }, [refresh]);

  if (!source.history) return <div className="panel-page history-panel"><h2><HistoryIcon size={18} /> 保存履歴</h2>
    <SessionSteps store={store} />
    <BrowserSnapshots store={store} source={source as PreviewSource} />
    <p className="muted">「この工房での操作」は、ページを開き直すと消えます。「自動の控え」は、AIの返事を取り込む前と1日1回、このブラウザに残します（作品ごとに新しい{SNAPSHOT_LIMIT}件）。</p>
    <p className="muted">どちらもこのブラウザの中だけにあります。節目ごとに、左の欄の下にある「ZIPに書き出す」で手元に残してください（手元の工房 <code>pnpm studio</code> では、ファイルごとの保存履歴も残ります）。</p></div>;

  const restore = async (entry: HistoryEntryView) => {
    if (!source.restoreHistory) return;
    if (store.dirty.has(entry.file)) { store.log("warn", `${entry.file} に保存待ちの変更があります。保存が終わってから戻してください`); return; }
    if (!window.confirm(`${entry.file} を、この変更の「前」の内容に戻します。\n（戻したこと自体も履歴に残るので、あとでやり直せます）`)) return;
    setBusy(true);
    const result = await source.restoreHistory(entry.id, "before");
    setBusy(false);
    store.log(result.ok ? "ok" : "error", result.ok ? `${entry.file} を ${new Date(entry.at).toLocaleString()} の変更前に戻しました` : `戻せません: ${result.error}`);
    void refresh();
  };
  const togglePreview = async (entry: HistoryEntryView) => {
    setOpen(current => current === entry.id ? null : entry.id);
    if (entry.id in preview || !source.historyText) return;
    const text = await source.historyText(entry.id, "before").catch(() => null);
    setPreview(current => ({ ...current, [entry.id]: text }));
  };

  const files = Object.keys(store.texts).sort();
  return <div className="panel-page history-panel">
    <h2><HistoryIcon size={18} /> 保存履歴</h2>
    <SessionSteps store={store} />
    <p className="muted">工房での保存も、Codex／Claude Code などが外からファイルを書き換えたときも、変更前の内容を残しています（最新300件。<code>.rpg-studio/history/</code>）。何が変わったかを言葉で表示し、どの時点にも戻せます。</p>
    <div className="row">
      <select value={file} onChange={e => setFile(e.target.value)} aria-label="ファイルで絞り込む">
        <option value="">すべてのファイル</option>
        {files.map(f => <option key={f} value={f}>{f}</option>)}
      </select>
      <button onClick={() => void refresh()}><RefreshCw size={13} /> 更新</button>
    </div>
    {entries === null ? <p className="muted">読み込み中…</p> : !entries.length ? <p className="muted">まだ履歴はありません。</p> :
      <ol className="history-list">
        {entries.map(entry => <li key={entry.id} className={`history-entry source-${entry.source}`}>
          <div className="history-head">
            <time>{new Date(entry.at).toLocaleString()}</time>
            <code>{entry.file}</code>
            <span className="tag">{SOURCE_LABEL[entry.source]}</span>
          </div>
          <ul className="history-summary">{entry.summary.map((line, i) => <li key={i}>{line}</li>)}</ul>
          <div className="row">
            <button onClick={() => void togglePreview(entry)}>{open === entry.id ? "閉じる" : "変更前の内容を見る"}</button>
            {entry.beforeHash && <button disabled={busy} onClick={() => void restore(entry)}><RotateCcw size={13} /> この変更の前に戻す</button>}
          </div>
          {open === entry.id && <pre className="history-preview">{preview[entry.id] === undefined ? "読み込み中…" : preview[entry.id] ?? "（この時点ではファイルがありませんでした）"}</pre>}
        </li>)}
      </ol>}
  </div>;
}

/** この工房での操作（新しい順）: one entry per operation, with every file it changed; going back undoes it and every later one. */
function SessionSteps({ store }: { store: ProjectStore }) {
  const steps = store.timeline;
  if (!steps.length) return null;
  return <section className="timeline">
    <h3>この工房での操作（新しい順）</h3>
    <ol className="history-list">
      {[...steps].reverse().slice(0, 40).map((step, index) => {
        const files = Object.entries(step.files);
        return <li key={step.id} className="history-entry">
          <div className="history-head"><time>{new Date(step.at).toLocaleTimeString()}</time><b>{store.stepLabel(step)}</b>{files.length > 1 && <span className="tag">{files.length}ファイル</span>}</div>
          <ul className="history-summary">{files.flatMap(([path, f]) => summarizeChange(path, f.created ? undefined : f.before, f.after).slice(0, 2).map((line, i) => <li key={`${path}-${i}`}>{fileWord(path, store.texts)}: {line}</li>)).slice(0, 4)}</ul>
          <div className="row"><button onClick={() => { if (window.confirm(index === 0 ? `「${store.stepLabel(step)}」を元に戻します` : `「${store.stepLabel(step)}」と、そのあとの操作 ${index}件を元に戻します（新しい順に戻します）`)) store.rewindTo(step.id); }}><RotateCcw size={13} /> この操作の前まで戻す</button></div>
        </li>;
      })}
    </ol>
  </section>;
}

/** 自動の控え（ブラウザ版）: copies kept before AI imports and once a day; going back to one is itself one undo step. */
function BrowserSnapshots({ store, source }: { store: ProjectStore; source: PreviewSource }) {
  const [list, setList] = useState<BrowserSnapshot[] | null>(null);
  const projectId = source.project?.id;
  const refresh = useCallback(() => { if (projectId) listSnapshots(projectId).then(setList, () => setList([])); else setList([]); }, [projectId]);
  useEffect(refresh, [refresh]);
  if (!projectId) return null;
  const differs = (snap: BrowserSnapshot) => Object.keys(snap.texts).filter(f => store.texts[f] !== snap.texts[f]);
  const restore = async (snap: BrowserSnapshot) => {
    const files = differs(snap);
    if (!files.length) { store.log("info", "この控えと今の内容は同じです"); return; }
    const when = new Date(snap.at).toLocaleString();
    if (!window.confirm(`${when} の控え（${snap.label}）に戻します。\n変わるもの: ${files.map(f => fileWord(f, store.texts)).join("・")}\n戻す前の内容も控えに残し、上の「元に戻す」でも取り消せます。`)) return;
    await snapshotNow(store, "控えに戻す前");
    store.beginGroup(`${when} の控えに戻す`);
    for (const f of files) store.setFileText(f, snap.texts[f]!);
    store.endGroup();
    const added = Object.keys(store.texts).filter(f => snap.texts[f] === undefined);
    store.log("ok", `${when} の控えに戻しました（${files.map(f => fileWord(f, store.texts)).join("・")}）${added.length ? `。そのあとに作ったファイル（${added.join(", ")}）は残しています` : ""}`);
    refresh();
  };
  return <section className="timeline">
    <h3>自動の控え（このブラウザ）</h3>
    {list === null ? <p className="muted small">読み込み中…</p> : !list.length ? <p className="muted small">まだありません（AIの返事を取り込む前と、1日1回作られます）。</p> :
      <ol className="history-list">
        {list.map(snap => {
          const files = differs(snap);
          return <li key={snap.id} className="history-entry">
            <div className="history-head"><time>{new Date(snap.at).toLocaleString()}</time><b>{snap.label}</b></div>
            <div className="muted small">{files.length ? `今と違うもの: ${files.map(f => fileWord(f, store.texts)).join("・")}` : "今の内容と同じです"}</div>
            <div className="row">
              <button disabled={!files.length} onClick={() => void restore(snap)}><RotateCcw size={13} /> この控えに戻す</button>
              <button className="icon-button" title="この控えを消す" onClick={() => { if (window.confirm("この控えを消しますか？")) void deleteSnapshot(snap.id).then(refresh); }}>消す</button>
            </div>
          </li>;
        })}
      </ol>}
  </section>;
}
