import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, ClipboardCopy, Sparkles } from "lucide-react";
import { AI_FOCUS, aiFocus, focusPack, splitLink } from "@rpg/schema";
import { checkProposal, insideFocus, takeProposal, type CheckedProposal } from "../lib/proposal";
import type { ProjectStore } from "../lib/useProject";
import ProposalResult from "./ProposalResult";

const OPEN_KEY = "rpg-studio:ask-ai-open";
const readOpen = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) ?? "{}") as Record<string, boolean>; } catch { return {}; } };

/**
 * 「AIで作る」: 画面ごとに、AI（ChatGPT・Claude など）に頼む依頼文を作り、返事を確かめて取り込む。
 * 工房からAIには何も送らない（作り手がコピーして貼る）。依頼文にはその画面の今のデータ・データの形・意味・IDが入る。
 * `choose` で、ほかの画面向けの依頼にも切り替えられる（チャットで作る画面など）。
 */
/** What a taken proposal put: `kind` and `id` of each target (and `map` for things on a map), with the value. */
export interface TakenThing { kind: string; id: string; map?: string; value: unknown }

export default function AskAiBox({ store, focus: initial, mapId, choose = false, defaultOpen = false, onTaken }: {
  store: ProjectStore; focus: string; mapId?: string; choose?: boolean; defaultOpen?: boolean;
  /** Called after taking a proposal, so the screen can open what was just made. */
  onTaken?: (things: TakenThing[]) => void;
}) {
  const [focusId, setFocusId] = useState(initial);
  const focus = aiFocus(focusId) ?? AI_FOCUS[0]!;
  const [open, setOpen] = useState(() => readOpen()[initial] ?? defaultOpen);
  const [request, setRequest] = useState("");
  const [idea, setIdea] = useState(true);
  const [answer, setAnswer] = useState("");
  const [checked, setChecked] = useState<CheckedProposal | null>(null);
  const [copied, setCopied] = useState("");
  const [shown, setShown] = useState(false);
  const hasIdea = store.texts["IDEA.md"] !== undefined;
  const maps = useMemo(() => { try { return (JSON.parse(store.texts["project.json"] ?? "{}") as { maps?: Array<{ id: string; title?: string }> }).maps ?? []; } catch { return []; } }, [store.texts]);
  const [chosenMap, setChosenMap] = useState(mapId ?? maps[0]?.id ?? "");
  const usedMap = mapId ?? chosenMap;
  const pack = useMemo(() => focusPack(store.texts, focus.id, request, { mapId: usedMap, idea: idea && hasIdea }), [store.texts, focus.id, request, usedMap, idea, hasIdea]);

  const toggle = () => { const next = !open; setOpen(next); try { localStorage.setItem(OPEN_KEY, JSON.stringify({ ...readOpen(), [initial]: next })); } catch { /* optional */ } };
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(""), 1800); }
    catch { setShown(true); store.log("warn", "クリップボードに書けませんでした。「依頼文を見る」から選んでコピーしてください"); }
  };
  const check = () => setChecked(checkProposal(store, answer, insideFocus(focus)));
  const take = () => {
    if (!checked) return;
    takeProposal(store, checked, `AIの${focus.label}の変更案`);
    const things = (checked.set?.changes ?? []).flatMap(op => op.op === "put" ? [{ ...splitLink(op.target), value: op.value }] : []);
    setChecked(null); setAnswer("");
    // let the new data reach the screen first
    if (onTaken && things.length) window.setTimeout(() => onTaken(things), 0);
  };

  if (!open) return <button className="ask-ai-bar" onClick={toggle} aria-expanded={false}>
    <Sparkles size={14} /><b>AIで作る</b><span className="muted">{focus.label}を ChatGPT・Claude などに頼む</span><ChevronRight size={14} />
  </button>;

  return <section className="ask-ai card" aria-label={`AIで作る: ${focus.label}`}>
    <header className="row">
      <button className="ask-ai-title" onClick={toggle} aria-expanded={true}><Sparkles size={15} /><b>AIで作る</b><ChevronDown size={14} /></button>
      {choose
        ? <select value={focus.id} onChange={e => { setFocusId(e.target.value); setChecked(null); }} aria-label="何を頼む？">{AI_FOCUS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
        : <span className="tag">{focus.label}</span>}
      {focus.id === "map" && !mapId && maps.length > 1 && <select value={chosenMap} onChange={e => setChosenMap(e.target.value)} aria-label="マップ">{maps.map(m => <option key={m.id} value={m.id}>{m.title ?? m.id}</option>)}</select>}
    </header>
    <p className="muted small">頼みたいことを書いて依頼文をコピーし、ChatGPT・Claude などのチャットに貼ってください。返事をまるごと下に貼ると、工房が形の検証と自動テストをしてから取り込みます。工房からAIには何も送りません。</p>

    <div className="ask-ai-step">
      <b className="small">1. 頼みたいこと</b>
      <textarea rows={3} value={request} onChange={e => setRequest(e.target.value)} placeholder={`例: ${focus.ideas[0] ?? ""}`} aria-label="AIに頼みたいこと" />
      <div className="chips">{focus.ideas.map(text => <button key={text} className="chip" onClick={() => setRequest(text)} title="この文を入れる">{text}</button>)}</div>
      <div className="row">
        <button className="primary" disabled={!request.trim()} onClick={() => void copy("pack", pack)}><ClipboardCopy size={13} /> {copied === "pack" ? "コピーしました。AIに貼ってください" : "依頼文をコピー"}</button>
        {hasIdea && <label className="check small"><input type="checkbox" checked={idea} onChange={e => setIdea(e.target.checked)} /> 発想ノートも渡す</label>}
        <button className="link-button small" onClick={() => setShown(s => !s)}>{shown ? "依頼文を閉じる" : `依頼文を見る（${Math.ceil(pack.length / 1000)}千字）`}</button>
      </div>
      {shown && <textarea className="chat-answer" rows={8} readOnly value={pack} onFocus={e => e.currentTarget.select()} aria-label="依頼文" />}
    </div>

    <div className="ask-ai-step">
      <b className="small">2. AIの返事を貼る</b>
      <textarea className="chat-answer" rows={5} value={answer} placeholder="AIの返事をまるごと貼り付けてください。貼ると自動で確かめます（```rpg-change のブロックを工房が探します）" onChange={e => { setAnswer(e.target.value); setChecked(null); }}
        onPaste={e => { const el = e.currentTarget; window.setTimeout(() => { if (el.value.trim()) setChecked(checkProposal(store, el.value, insideFocus(focus))); }, 0); }} aria-label="AIの返事" />
      <div className="row"><button className={checked ? "" : "primary"} disabled={!answer.trim()} onClick={check}>{checked ? "もう一度確かめる" : "確かめる（検証と自動テスト）"}</button></div>
      {checked && <ProposalResult key={answer} store={store} checked={checked} onTake={take} copy={(k, t) => void copy(k, t)} copied={copied} />}
    </div>
  </section>;
}
