import { takeImportNotice } from "./importGame";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadProjectContent, type Diagnostic, type GameContent } from "@rpg/schema";
import type { GameSystem } from "@rpg/engine";
import type { BuildStatus, ConflictResponse } from "../../../packages/local-server/src/protocol";
import type { ProjectSource } from "./source";
import { moduleDiagnostics } from "../../../packages/modules/src/index";

export const HISTORY_LIMIT = 100;

export interface LogEntry { id: number; at: Date; level: "info" | "ok" | "warn" | "error"; text: string }
/** One undo step: every file one operation changed (before / after). `created`: the file did not exist before. */
export interface UndoStep { id: number; at: number; label: string; files: Record<string, { before: string; after: string; created?: boolean }> }

/** What a project file is, in the creator's words (for undo labels and messages). */
export function fileWord(path: string, texts: Record<string, string>): string {
  if (path === "project.json") return "ゲーム全体の設定";
  if (path === "IDEA.md") return "発想ノート";
  if (path === "todo.json") return "作業カード";
  if (/^tests\//.test(path)) return "自動テスト";
  if (/\.song\.json$/.test(path)) return "曲";
  try {
    const project = JSON.parse(texts["project.json"] ?? "{}") as { maps?: Array<{ path: string; title?: string; id: string }>; databasePath?: string; dialoguesPath?: string; eventsPath?: string; rulesPath?: string; tilesetPath?: string; assetsPath?: string };
    const map = project.maps?.find(m => m.path === path);
    if (map) return `マップ「${map.title ?? map.id}」`;
    if (path === (project.databasePath ?? "database.json")) return "敵・アイテム・仲間など";
    if (path === (project.dialoguesPath ?? "dialogues/dialogues.json")) return "会話";
    if (path === (project.eventsPath ?? "events/events.json")) return "イベント";
    if (path === (project.rulesPath ?? "rules.json")) return "ルール";
    if (path === (project.tilesetPath ?? "tiles.json")) return "タイル";
    if (path === (project.assetsPath ?? "assets.json")) return "素材の一覧";
  } catch { /* broken project.json: show the path */ }
  if (/^maps\//.test(path)) return "マップ";
  return path;
}
export interface Conflict extends ConflictResponse { mine: string }

export function formatJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function useProject(source: ProjectSource) {
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [externallyChanged, setExternallyChanged] = useState<Set<string>>(new Set());
  const [build, setBuild] = useState<BuildStatus | null>(null);
  const [projectInfo, setProjectInfo] = useState<{ projectDir: string; repoRoot?: string }>({ projectDir: "" });
  const [systems, setSystems] = useState<GameSystem[]>([]);
  const [systemsVersion, setSystemsVersion] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [historyTick, setHistoryTick] = useState(0);

  const textsRef = useRef(texts);
  textsRef.current = texts;
  const hashes = useRef<Record<string, string>>({});
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const timers = useRef<Record<string, number>>({});
  /**
   * 元に戻す（操作単位）: 1回の操作（1筆の塗り・しかけ箱・AIの取り込み・作曲…）で変わったファイルを全部まとめて1段にする。
   * 新しい順に積み、元に戻すと、その操作で変わったファイルが全部いっしょに戻る。操作履歴（保存履歴の画面）もこの段を使う。
   */
  const undoStack = useRef<UndoStep[]>([]);
  const redoStack = useRef<UndoStep[]>([]);
  const stepId = useRef(0);
  const lastEditedFile = useRef<string | null>(null);
  const group = useRef<{ open: boolean; label?: string; step?: UndoStep; implicit?: boolean }>({ open: false });
  /** Closes the open group; a step where nothing really changed (a click without a drag) is dropped. */
  const closeGroup = () => {
    const step = group.current.step;
    group.current = { open: false };
    if (step && Object.values(step.files).every(f => f.before === f.after && !f.created)) undoStack.current = undoStack.current.filter(s => s !== step);
  };
  const logId = useRef(0);

  const log = useCallback((level: LogEntry["level"], text: string) => {
    setLogs(current => [{ id: ++logId.current, at: new Date(), level, text }, ...current].slice(0, 200));
  }, []);

  /* ---------------------------------------------------------- load */
  const reload = useCallback(async (paths?: string[]) => {
    try {
      const snapshot = await source.load();
      setProjectInfo({ projectDir: snapshot.projectDir, repoRoot: snapshot.repoRoot });
      // Update the ref right away too, so an edit made just after a reload (e.g. import → register) builds on the reloaded text.
      const current = textsRef.current;
      let next: Record<string, string>;
      if (!paths) next = snapshot.texts;
      else {
        next = { ...current };
        for (const path of paths) {
          if (snapshot.texts[path] === undefined) delete next[path];
          else next[path] = snapshot.texts[path]!;
        }
        // New files (e.g. a map an agent just added and referenced).
        for (const [path, text] of Object.entries(snapshot.texts)) if (!(path in current)) next[path] = text;
      }
      textsRef.current = next;
      setTexts(next);
      if (paths) for (const path of paths) { if (snapshot.hashes[path]) hashes.current[path] = snapshot.hashes[path]!; }
      else hashes.current = { ...snapshot.hashes };
      for (const path of Object.keys(snapshot.hashes)) if (!(path in hashes.current)) hashes.current[path] = snapshot.hashes[path]!;
      setStatus("ready");
      return snapshot;
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
      setStatus("error");
      return null;
    }
  }, [source]);

  useEffect(() => { void reload().then(s => { if (!s) return; log("info", `${s.projectDir} を開きました${source.kind === "local" ? "（手元のファイル）" : ""}`); const notice = takeImportNotice(); if (notice) log("ok", notice); }); }, [reload, log, source.kind]);

  /* ---------------------------------------------------------- systems */
  useEffect(() => {
    if (source.kind !== "preview") return;
    void source.loadSystems(null).then(list => { setSystems(list); setSystemsVersion("preview"); });
  }, [source]);

  const refreshSystems = useCallback(async (version: string | null) => {
    if (!version || version === systemsVersion) return;
    try {
      const list = await source.loadSystems(version);
      setSystems(list);
      setSystemsVersion(version);
      log("ok", `ビルド ${version} の独自システム(${list.map(s => s.id).join(", ") || "なし"})を試遊に反映しました。試遊中の状態はリセットされます`);
    } catch (error) {
      log("error", `独自システムを読み込めません: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [source, systemsVersion, log]);

  /* ---------------------------------------------------------- polling (local) */
  useEffect(() => {
    if (!source.changes) return;
    let cursor = 0;
    let stopped = false;
    let lastBuildKey = "";
    const tick = async () => {
      try {
        const response = await source.changes!(cursor);
        cursor = response.cursor;
        const external = response.changes.filter(change => !change.path.startsWith("engine:") && change.hash !== hashes.current[change.path] && (change.path in textsRef.current || change.kind === "add"));
        const clean = external.filter(change => !dirtyRef.current.has(change.path)).map(change => change.path);
        const clashing = external.filter(change => dirtyRef.current.has(change.path)).map(change => change.path);
        if (clean.length) { await reload(clean); log("info", `外部で変更されたファイルを再読込: ${clean.join(", ")}`); }
        // What changed, in game terms (from the server's save history), so an AI's edit is easy to follow.
        for (const change of external) if (change.summary?.length) log("info", `変更の要約 ${change.path}: ${change.summary.join(" ／ ")}`);
        if (clashing.length) {
          setExternallyChanged(current => new Set([...current, ...clashing]));
          log("warn", `未保存の変更があるファイルが外部でも変更されました: ${clashing.join(", ")}`);
        }
        const key = `${response.build.state}:${response.build.version}:${response.build.diagnostics.length}`;
        if (key !== lastBuildKey) {
          lastBuildKey = key;
          setBuild(response.build);
          if (response.build.state === "error") log("error", `ビルド失敗（直前の正常版${response.build.version ? ` ${response.build.version}` : ""}で試遊を続けられます）`);
          if (response.build.state === "ready") void refreshSystems(response.build.version);
        }
      } catch (error) {
        setBuild(current => current ? { ...current, state: "error", diagnostics: [`ERROR ローカルサーバーに接続できません: ${error instanceof Error ? error.message : String(error)}`] } : current);
      }
      if (!stopped) window.setTimeout(tick, 1000);
    };
    void tick();
    return () => { stopped = true; };
  }, [source, reload, refreshSystems, log]);

  /* ---------------------------------------------------------- saving */
  const flush = useCallback(async (path: string) => {
    window.clearTimeout(timers.current[path]);
    const content = textsRef.current[path];
    if (content === undefined) return;
    const result = await source.save(path, content, hashes.current[path] ?? "");
    if (result.ok) {
      hashes.current[path] = result.hash;
      if (textsRef.current[path] === content) setDirty(current => { const next = new Set(current); next.delete(path); return next; });
      setExternallyChanged(current => { if (!current.has(path)) return current; const next = new Set(current); next.delete(path); return next; });
    } else if ("conflict" in result) {
      setConflicts(current => [...current.filter(c => c.path !== path), { ...result.conflict, mine: content }]);
      log("warn", `${path} は外部で変更されていたため保存を止めました。内容を確認して選んでください`);
    } else {
      log("error", `${path} を保存できません: ${result.error}`);
    }
  }, [source, log]);

  const scheduleSave = useCallback((path: string) => {
    window.clearTimeout(timers.current[path]);
    timers.current[path] = window.setTimeout(() => void flush(path), 450);
  }, [flush]);

  /* ---------------------------------------------------------- editing */
  const setFileText = useCallback((path: string, text: string, options: { record?: boolean } = {}) => {
    const previous = textsRef.current[path];
    if (previous === text) return;
    lastEditedFile.current = path;
    if (options.record !== false) {
      // Everything one click changes (several files, several updates) is one step: an implicit group closes after this task.
      if (!group.current.open) { group.current = { open: true, implicit: true }; queueMicrotask(() => { if (group.current.implicit) { closeGroup(); setHistoryTick(t => t + 1); } }); }
      let step = group.current.open ? group.current.step : undefined;
      if (!step) {
        step = { id: ++stepId.current, at: Date.now(), label: group.current.label ?? "", files: {} };
        undoStack.current = [...undoStack.current, step].slice(-HISTORY_LIMIT);
        redoStack.current = [];
        if (group.current.open) group.current.step = step;
      }
      const entry = step.files[path];
      if (entry) entry.after = text;
      else step.files[path] = previous === undefined ? { before: "", after: text, created: true } : { before: previous, after: text };
      setHistoryTick(t => t + 1);
    }
    textsRef.current = { ...textsRef.current, [path]: text };
    setTexts(textsRef.current);
    setDirty(current => current.has(path) ? current : new Set(current).add(path));
    scheduleSave(path);
  }, [scheduleSave]);

  const updateJson = useCallback(<T,>(path: string, recipe: (value: T) => T | void) => {
    const text = textsRef.current[path];
    if (text === undefined) return;
    let value: T;
    try { value = JSON.parse(text) as T; } catch { log("error", `${path} がJSONとして壊れているため画面から編集できません。データ画面で修正してください`); return; }
    const draft = structuredClone(value);
    const result = recipe(draft);
    setFileText(path, formatJson(result === undefined ? draft : result));
  }, [setFileText, log]);

  /** Groups many edits (one paint stroke, a gimmick, an AI proposal…) into a single undo step. `label` names it in the undo button and the history. */
  const beginGroup = useCallback((label?: string) => { if (group.current.implicit) closeGroup(); group.current = { open: true, label }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const endGroup = useCallback(() => { closeGroup(); setHistoryTick(t => t + 1); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Applies one side of a step to every file it changed. Files changed again elsewhere since then are listed first (the caller confirms). */
  const applyStep = useCallback((step: UndoStep, side: "before" | "after") => {
    for (const [path, f] of Object.entries(step.files)) {
      if (f.created && side === "before") continue; // a new file cannot be removed from here; it is left as it is (nothing points at it after the undo)
      setFileText(path, side === "before" ? f.before : f.after, { record: false });
    }
  }, [setFileText]);
  const changedSince = (step: UndoStep, side: "before" | "after") => Object.entries(step.files).filter(([path, f]) => textsRef.current[path] !== (side === "before" ? f.after : f.before)).map(([path]) => fileWord(path, textsRef.current));
  const stepLabel = (step: UndoStep) => step.label || Object.keys(step.files).map(p => fileWord(p, textsRef.current)).join("・");

  /** Undo the last operation: every file it changed goes back together. */
  const undo = useCallback(() => {
    const step = undoStack.current.at(-1);
    if (!step) return false;
    const moved = changedSince(step, "before");
    if (moved.length && !window.confirm(`「${stepLabel(step)}」を元に戻します。\nこの操作のあとに ${moved.join("・")} がほかの所でも変わっています。元に戻すと、その変更も消えます。戻しますか？`)) return false;
    undoStack.current = undoStack.current.slice(0, -1);
    redoStack.current = [...redoStack.current, step];
    applyStep(step, "before");
    const created = Object.entries(step.files).filter(([, f]) => f.created).map(([p]) => p);
    log("info", `元に戻しました: ${stepLabel(step)}${created.length ? `（新しく作ったファイル ${created.join(", ")} は残っています。どこからも使われていません）` : ""}`);
    setHistoryTick(t => t + 1);
    return true;
  }, [applyStep, log]); // eslint-disable-line react-hooks/exhaustive-deps

  const redo = useCallback(() => {
    const step = redoStack.current.at(-1);
    if (!step) return false;
    redoStack.current = redoStack.current.slice(0, -1);
    undoStack.current = [...undoStack.current, step];
    applyStep(step, "after");
    log("info", `やり直しました: ${stepLabel(step)}`);
    setHistoryTick(t => t + 1);
    return true;
  }, [applyStep, log]); // eslint-disable-line react-hooks/exhaustive-deps

  const history = useMemo(() => ({
    canUndo: undoStack.current.length > 0,
    canRedo: redoStack.current.length > 0,
    undoLabel: undoStack.current.length ? stepLabel(undoStack.current.at(-1)!) : "",
    redoLabel: redoStack.current.length ? stepLabel(redoStack.current.at(-1)!) : "",
  }), [historyTick]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------------------------------------------------- conflicts */
  const resolveConflict = useCallback(async (path: string, choice: "theirs" | "mine") => {
    window.clearTimeout(timers.current[path]);
    const conflict = conflicts.find(c => c.path === path);
    if (!conflict) return;
    setConflicts(current => current.filter(c => c.path !== path));
    hashes.current[path] = conflict.latestHash;
    if (choice === "theirs") {
      textsRef.current = { ...textsRef.current, [path]: conflict.latestContent };
      setTexts(textsRef.current);
      setDirty(current => { const next = new Set(current); next.delete(path); return next; });
      log("info", `${path}: ディスクの内容を読み込みました（画面側の変更は破棄）`);
    } else {
      textsRef.current = { ...textsRef.current, [path]: conflict.mine };
      setTexts(textsRef.current);
      await flush(path);
      log("warn", `${path}: 画面の内容で上書きしました`);
    }
    setExternallyChanged(current => { const next = new Set(current); next.delete(path); return next; });
  }, [conflicts, flush, log]);

  /** For editors that keep a local draft: the file changed underneath the draft, so ask instead of overwriting. */
  const raiseConflict = useCallback((path: string, mine: string) => {
    setConflicts(current => [...current.filter(c => c.path !== path), { error: "conflict", path, latestContent: textsRef.current[path] ?? "", latestHash: hashes.current[path] ?? "", mine }]);
    log("warn", `${path} は編集中に外部で変更されました。どちらを残すか選んでください`);
  }, [log]);

  /* ---------------------------------------------------------- derived */
  const loaded = useMemo(() => {
    if (!Object.keys(texts).length) return { content: null, diagnostics: [] as Diagnostic[] };
    const result = loadProjectContent(texts);
    // Genre modules (novel / puzzle / shooter …) check their own startScene / battle-mode arguments.
    return result.content ? { ...result, diagnostics: [...result.diagnostics, ...moduleDiagnostics(result.content)] } : result;
  }, [texts]);
  const lastGood = useRef<GameContent | null>(null);
  if (loaded.content) lastGood.current = loaded.content;

  const requestBuild = useCallback(async () => {
    if (!source.requestBuild) { log("info", "ブラウザ版では、試遊がいつも最新の内容を使います（ビルドは要りません）"); return; }
    setBuild(await source.requestBuild());
    log("info", "再ビルドを要求しました");
  }, [source, log]);

  return {
    source, status, loadError, texts, projectInfo, dirty, conflicts, externallyChanged, build, systems, systemsVersion, logs,
    content: loaded.content, lastGoodContent: lastGood.current, diagnostics: loaded.diagnostics, lastEditedFile: lastEditedFile.current,
    log, setFileText, updateJson, raiseConflict, beginGroup, endGroup, undo, redo, history, resolveConflict, requestBuild, reload,
    /** 操作履歴: the undo steps of this session, oldest first. */
    timeline: undoStack.current,
    stepLabel,
    /** Go back to just before one operation: it and every later one are undone (newest first). */
    rewindTo: (id: number) => {
      let guard = 0;
      while (guard++ < HISTORY_LIMIT && undoStack.current.some(s => s.id === id) && undo()) { /* keep undoing */ }
    },
  };
}

export type ProjectStore = ReturnType<typeof useProject>;
