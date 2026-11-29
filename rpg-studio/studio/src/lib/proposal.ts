import { applyChangeSet, friendlyDiagnostic, loadProjectContent, parseChangeSet, proposalChecks, splitLink, type AiFocus, type ChangeSet } from "@rpg/schema";
import { runScenario, ScenarioSchema } from "../../../packages/engine/src/scenario";
import { withModules } from "../../../packages/modules/src/index";
import { summarizeChange } from "../../../packages/local-server/src/summary";
import { fileWord, type ProjectStore } from "./useProject";
import { snapshotNow } from "./backup";

export interface CheckedProposal { set?: ChangeSet; next: Record<string, string>; changed: string[]; notes: string[]; summary: string[]; problems: string[]; outside: string[] }

/**
 * AIの返事（```rpg-change）を、今のプロジェクトに当てはめて確かめる: 形の検証・参照の検証・自動テスト。
 * 保存はしない（takeProposal で取り込む）。`inside` を渡すと、その画面の外のデータを変える操作を outside に挙げる。
 */
export function checkProposal(store: ProjectStore, answer: string, inside?: (target: string) => boolean): CheckedProposal {
  const parsed = parseChangeSet(answer);
  if (!parsed.set) return { next: store.texts, changed: [], notes: [], summary: [], problems: [parsed.error!], outside: [] };
  const applied = applyChangeSet(store.texts, parsed.set);
  const problems = [...applied.errors, ...proposalChecks(applied.texts, parsed.set)];
  const loaded = loadProjectContent(applied.texts);
  // in the creator's words first; the exact place (for the AI) in brackets
  for (const d of loaded.diagnostics) if (d.severity === "error") problems.push(`${friendlyDiagnostic(d, applied.texts)}（${d.file}${d.at ? ` › ${d.at}` : ""}）`);
  if (loaded.content && !problems.length) {
    const systems = withModules(loaded.content, store.systems);
    for (const file of Object.keys(applied.texts).filter(f => f.startsWith("tests/") && f.endsWith(".scenario.json")).sort()) {
      try {
        const scenario = ScenarioSchema.parse(JSON.parse(applied.texts[file]!));
        const r = runScenario(loaded.content, systems, scenario);
        if (!r.ok) problems.push(`自動テスト ${file} が失敗: steps[${r.failedStep ?? "?"}] ${r.message ?? ""}`);
      } catch (e) { problems.push(`自動テスト ${file} を読めません: ${e instanceof Error ? e.message : String(e)}`); }
    }
  }
  const summary = applied.changed.flatMap(file => summarizeChange(file, store.texts[file], applied.texts[file]).map(line => `${file}: ${line}`));
  const outside = inside ? parsed.set.changes.flatMap(op => (op.op === "put" || op.op === "remove") && !inside(op.target) ? [op.target] : []) : [];
  return { set: parsed.set, next: applied.texts, changed: applied.changed, notes: [...(parsed.extracted ? ["返事から変更データだけを取り出しました"] : []), ...applied.notes], summary, problems, outside };
}

/** Saves a checked proposal as one undo step. */
export function takeProposal(store: ProjectStore, checked: CheckedProposal, from = "AIの変更案") {
  // the browser version keeps a copy first (undo is lost when the page is closed; this copy is not)
  void snapshotNow(store, `${from}を取り込む前`);
  store.beginGroup(`${from}を取り込む`);
  for (const file of checked.changed) if (checked.next[file] !== undefined) store.setFileText(file, checked.next[file]!);
  store.endGroup();
  store.log("ok", `${from}を取り込みました（${checked.changed.map(f => fileWord(f, store.texts)).join("・")}）。上の「元に戻す」（Ctrl+Z）1回で、全部まとめて取り込む前に戻ります`);
}

/** The proposal fills in player-facing decisions or leaves questions open: the creator confirms before taking it. */
export const needsReview = (checked: CheckedProposal | null) => Boolean(checked?.set && (
  checked.set.assumptions === undefined || checked.set.unresolved === undefined ||
  checked.set.assumptions.length > 0 || checked.set.unresolved.length > 0
));

/** Targets a screen's request may change without a warning: its kinds, its settings, flags, variables and tests. */
export const insideFocus = (focus: AiFocus) => (target: string) => {
  const { kind, id } = splitLink(target);
  return focus.kinds.includes(kind) || ["flag", "variable", "test"].includes(kind) || (kind === "setting" && (focus.kinds.includes("setting") || focus.settings.includes(id)));
};
