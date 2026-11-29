import { useState } from "react";
import { CheckCircle2, ClipboardCopy, XCircle } from "lucide-react";
import { fixPack } from "@rpg/schema";
import { needsReview, type CheckedProposal } from "../lib/proposal";
import type { ProjectStore } from "../lib/useProject";

/**
 * AIの返事を確かめた結果: 変わる所・AIが補った前提・未決のこと・問題。
 * 問題があれば「直してほしい点をコピー」（AIに貼り戻す）、なければ「取り込む」。
 */
export default function ProposalResult({ store, checked, onTake, copy, copied }: {
  store: ProjectStore; checked: CheckedProposal; onTake: () => void;
  copy: (key: string, text: string) => void; copied: string;
}) {
  const [reviewed, setReviewed] = useState(false);
  const review = needsReview(checked);
  return <div className="chat-result">
    {checked.notes.length > 0 && <ul>{checked.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
    {checked.outside.length > 0 && <p className="text-amber small">この画面の外のデータも変わります: {checked.outside.map(t => <code key={t}>{t}</code>)}（「変わる所」で確かめてください）</p>}
    {checked.summary.length > 0 && <details><summary>変わる所（{checked.summary.length}）</summary><ul className="small">{checked.summary.map((n, i) => <li key={i}>{n}</li>)}</ul></details>}
    {checked.set && <div className="chat-assumption-review">
      <b>AIが補った前提</b>
      {checked.set.assumptions === undefined
        ? <p className="text-amber small">返答に前提欄がありません。前提なしとは限らないため、差分を読んでから確認してください。</p>
        : checked.set.assumptions.length
          ? <ul>{checked.set.assumptions.map((item, index) => <li key={index}>{item}</li>)}</ul>
          : <p className="muted small">AIは追加前提なしと申告しています。</p>}
      <b>未決のこと</b>
      {checked.set.unresolved === undefined
        ? <p className="text-amber small">返答に未決事項欄がありません。発想や仕様にない判断が残っていないか確認してください。</p>
        : checked.set.unresolved.length
          ? <ul>{checked.set.unresolved.map((item, index) => <li key={index}>{item}</li>)}</ul>
          : <p className="muted small">AIは未決事項なしと申告しています。</p>}
      {review && <label className="chat-review-check">
        <input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
        <span>AIの補完・未決事項・変更差分を確認しました</span>
      </label>}
    </div>}
    {checked.problems.length
      ? <>
        <p className="error-text"><XCircle size={14} /> 取り込めません（{checked.problems.length}件）。下のボタンでコピーしてAIに貼り戻してください。</p>
        <ul className="small">{checked.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
        <button onClick={() => copy("fix", fixPack(store.texts, checked.set, checked.problems))}><ClipboardCopy size={13} /> {copied === "fix" ? "コピーしました" : "直してほしい点をコピー"}</button>
      </>
      : checked.changed.length
        ? <><p className="ok-text"><CheckCircle2 size={14} /> 検証と自動テストを通りました（{checked.changed.length}ファイル）。</p><button className="primary" disabled={review && !reviewed} onClick={onTake}>{review ? "前提を確認して取り込む" : "取り込む"}</button></>
        : <p className="muted">変わる所はありませんでした（相談への答えだけのときは、そのまま読んでください）。</p>}
  </div>;
}
