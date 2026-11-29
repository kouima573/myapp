import { useCallback, useEffect, useMemo, useState } from "react";
import { LOGO_URL } from "./lib/logo";
import { Image as ImageIcon, CheckCircle2, ChevronDown, ChevronUp, Database, FlaskConical, Gamepad2, Lightbulb, Loader2, Map as MapIcon, MessageSquare, Plus, ScrollText, Swords, Code2, Palette, Library, XCircle, AlertTriangle, Save, History as HistoryIcon, Globe2, Search, GraduationCap, Music, Hexagon, LifeBuoy, Undo2, Redo2, MessagesSquare, HardDrive, UserRound } from "lucide-react";
import { GameMapSchema, TilesetSchema, type AssetNav, type GameContent, type GameMap, type GameState } from "@rpg/schema";
import { loadImages, type ImageMap } from "../../packages/runtime/src/render";
import MapEditor, { type Selection } from "./components/MapEditor";
import Inspector from "./components/Inspector";
import PlayPanel from "./components/PlayPanel";
import DataPanel from "./components/DataPanel";
import ChecksPanel from "./components/ChecksPanel";
import AssetsPanel from "./components/AssetsPanel";
import IdeaPanel from "./components/IdeaPanel";
import StoryPanel from "./components/StoryPanel";
import RulesPanel from "./components/RulesPanel";
import DatabasePanel from "./components/DatabasePanel";
import ScriptsPanel from "./components/ScriptsPanel";
import PixelEditor from "./components/PixelEditor";
import LibraryPanel from "./components/LibraryPanel";
import HistoryPanel from "./components/HistoryPanel";
import WorldPanel from "./components/WorldPanel";
import SearchPanel from "./components/SearchPanel";
import TutorialPanel from "./components/TutorialPanel";
import MusicPanel from "./components/MusicPanel";
import StartScreen, { backToStart, sampleChosen, takeOpenSection } from "./components/StartScreen";
import { SECTION_GROUPS, searchNav } from "./lib/navigation";
import ScreenGuide from "./components/ScreenGuide";
import SkillBoardPanel from "./components/SkillBoardPanel";
import HelpPanel from "./components/HelpPanel";
import ChatPanel from "./components/ChatPanel";
import AssetMakerPanel from "./components/AssetMakerPanel";
import BrowserPanel from "./components/BrowserPanel";
import ProjectDock from "./components/ProjectDock";
import ExperiencePanel from "./components/ExperiencePanel";
import { glossaryLookup } from "./lib/glossary";
import { generateDungeon } from "../../packages/engine/src/dungeon";
import CodeFinder from "./components/CodeFinder";
import ConflictDialog from "./components/ConflictDialog";
import { useProject } from "./lib/useProject";
import { autoId } from "./lib/autoId";
import { exportProjectZip } from "./lib/backup";
import ErrorBoundary from "./components/ErrorBoundary";
import type { PreviewSource, ProjectSource } from "./lib/source";

type Section = "idea" | "experience" | "map" | "story" | "rules" | "database" | "scripts" | "pixel" | "library" | "play" | "data" | "assets" | "checks" | "history" | "world" | "search" | "tutorial" | "song" | "skills" | "help" | "chat" | "projects" | "character";
const SECTIONS: Array<{ id: Section; label: string; icon: typeof MapIcon }> = [
  { id: "projects", label: "作品の一覧・取り込み・公開", icon: HardDrive },
  { id: "experience", label: "独立作品", icon: Code2 },
  { id: "tutorial", label: "はじめての5分", icon: GraduationCap },
  { id: "idea", label: "発想", icon: Lightbulb },
  { id: "chat", label: "チャットで作る", icon: MessagesSquare },
  { id: "map", label: "マップ", icon: MapIcon },
  { id: "world", label: "ワールド全体図", icon: Globe2 },
  { id: "story", label: "会話・イベント", icon: MessageSquare },
  { id: "rules", label: "ルール・特性", icon: ScrollText },
  { id: "database", label: "敵・アイテム・仲間", icon: Swords },
  { id: "skills", label: "スキルボード", icon: Hexagon },
  { id: "scripts", label: "スクリプト（コード）", icon: Code2 },
  { id: "character", label: "素材作り（キャラ・敵・タイル・背景）", icon: UserRound },
  { id: "pixel", label: "ドット絵", icon: Palette },
  { id: "library", label: "素材ライブラリ", icon: Library },
  { id: "song", label: "音楽（BGM・効果音）", icon: Music },
  { id: "play", label: "試遊", icon: Gamepad2 },
  { id: "data", label: "データ", icon: Database },
  { id: "search", label: "検索・置換", icon: Search },
  { id: "assets", label: "素材", icon: ImageIcon },
  { id: "checks", label: "検証", icon: FlaskConical },
  { id: "history", label: "保存履歴", icon: HistoryIcon },
  { id: "help", label: "ヘルプ・完成チェック", icon: LifeBuoy },
];

/** 絵と音: five screens shown as one entry in the sidebar, with tabs on top. */
const ART_TABS: Array<{ id: Section; label: string }> = [
  { id: "assets", label: "このゲームの素材" }, { id: "character", label: "キャラ・敵・タイルを作る" }, { id: "pixel", label: "ドット絵" }, { id: "song", label: "音楽" }, { id: "library", label: "素材ライブラリ" },
];
const ART_SECTIONS = new Set<string>(ART_TABS.map(t => t.id));
/** かんたん表示: the screens a first game needs. The rest stay reachable from 画面さがし and「すべての画面を表示」. */
const SIMPLE_SECTIONS = new Set<string>(["tutorial", "idea", "chat", "help", "map", "story", "database", "play", "projects", ...ART_SECTIONS]);
const NAV_MODE_KEY = "rpg-studio:nav-mode";
type NavItem = { id: Section; label: string; icon: typeof MapIcon };

/** For the editor: the last valid project, with any map/tileset that parses on its own swapped in, so painting stays live even while another file has an error. */
function editorContent(texts: Record<string, string>, base: GameContent | null): GameContent | null {
  if (!base) return null;
  const maps: Record<string, GameMap> = { ...base.maps };
  for (const ref of base.project.maps) {
    try { const parsed = GameMapSchema.safeParse(JSON.parse(texts[ref.path] ?? "")); if (parsed.success) maps[ref.id] = parsed.data; } catch { /* keep last good */ }
  }
  let tileset = base.tileset;
  try { const parsed = TilesetSchema.safeParse(JSON.parse(texts[base.project.tilesetPath] ?? "")); if (parsed.success) tileset = parsed.data; } catch { /* keep */ }
  return { ...base, maps, tileset };
}

export default function App({ source }: { source: ProjectSource }) {
  const store = useProject(source);
  const [saveFailed, setSaveFailed] = useState<string | null>(null);
  useEffect(() => {
    if (source.kind !== "preview") return;
    (source as PreviewSource).onSaved = (state, message) => {
      if (state === "error") { setSaveFailed(message ?? "原因不明"); store.log("error", `このブラウザに保存できません: ${message ?? ""}（左下の「ZIPに書き出す」で残してください）`); }
      else if (state === "saved") setSaveFailed(null);
    };
  }, [source, store]);
  // problems outside the screens (a failed load, an async error) also reach the log
  useEffect(() => {
    const onError = (e: ErrorEvent) => store.log("error", `問題が起きました: ${e.message}`);
    const onRejection = (e: PromiseRejectionEvent) => store.log("error", `問題が起きました: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`);
    window.addEventListener("error", onError); window.addEventListener("unhandledrejection", onRejection);
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
  }, [store]);
  const [section, setSection] = useState<Section>(() => {
    const wanted = source.kind === "preview" ? takeOpenSection() : null;
    return SECTIONS.some(s => s.id === wanted) ? wanted as Section : "idea";
  });
  /** ブラウザ版: the start screen until a project is opened or the person chooses to look at the sample. */
  const [sampleOk, setSampleOk] = useState(() => sampleChosen());
  const preview = source.kind === "preview" ? source as PreviewSource : null;
  const showStart = Boolean(preview && !preview.project && !sampleOk);
  const sampleMode: "sample" | "copy" | null = preview ? (!preview.project ? "sample" : preview.project.origin === "sample" ? "copy" : null) : null;
  const isExperience = store.texts["experience.json"] !== undefined;
  useEffect(() => {
    if (isExperience && !["projects", "experience", "data"].includes(section)) setSection("experience");
    else if (!isExperience && section === "experience") setSection("idea");
  }, [isExperience, section]);
  const [findingCode, setFindingCode] = useState(false);
  const [mapId, setMapId] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [dataFile, setDataFile] = useState<string | null>(null);
  const [startAt, setStartAt] = useState<{ mapId: string; x: number; y: number; nonce: number } | null>(null);
  /** A whole game state to open in the play-test (e.g. where a scenario test failed). */
  const [playState, setPlayState] = useState<{ state: GameState; nonce: number } | null>(null);
  const [images, setImages] = useState<ImageMap>({});
  const [imageRevision, setImageRevision] = useState(0);
  const [theme, setTheme] = useState<"dark" | "light" | "contrast">(() => { try { const t = localStorage.getItem("rpg-studio:theme"); return t === "light" || t === "contrast" ? t : "dark"; } catch { return "dark"; } });
  useEffect(() => {
    if (theme === "dark") document.documentElement.removeAttribute("data-theme"); else document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("rpg-studio:theme", theme); } catch { /* optional */ }
  }, [theme]);
  useEffect(() => {
    const onHistoryKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (!event.ctrlKey && !event.metaKey) || event.altKey || section === "map" || store.conflicts.length) return;
      const key = event.key.toLowerCase();
      const undo = key === "z" && !event.shiftKey;
      const redo = key === "y" || (key === "z" && event.shiftKey);
      if (!undo && !redo) return;
      const target = event.target;
      if (target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) return;
      if (target instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset", "file", "color"].includes(target.type)) return;
      if (undo ? !store.history.canUndo : !store.history.canRedo) return;
      event.preventDefault();
      if (undo) store.undo(); else store.redo();
    };
    window.addEventListener("keydown", onHistoryKey);
    return () => window.removeEventListener("keydown", onHistoryKey);
  }, [section, store]);
  // 用語の説明 (010): field labels and section names explain themselves on hover.
  useEffect(() => {
    const apply = () => document.querySelectorAll<HTMLElement>(".field-label, .section-tab span, .side-heading, .panel-page h2, .card h3").forEach(el => {
      if (el.title || el.dataset.glossed) return;
      const tip = glossaryLookup(el.textContent ?? "");
      el.dataset.glossed = "1";
      // In the screen list the tooltip is enough; a dotted underline there looks like a link and adds noise.
      if (tip) { el.title = tip; if (!el.closest(".section-tab")) el.classList.add("has-gloss"); }
    });
    apply();
    const observer = new MutationObserver(() => apply());
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const [consoleOpen, setConsoleOpen] = useState(() => !window.matchMedia?.("(max-width: 900px)").matches);
  // On phones the screen list is one sideways-scrolling row: keep the open screen in view.
  useEffect(() => {
    if (!window.matchMedia?.("(max-width: 900px)").matches) return;
    document.querySelector<HTMLElement>(".section-tab.is-active")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [section]);

  const playContent = store.content ?? store.lastGoodContent;
  const editContent = useMemo(() => editorContent(store.texts, store.content ?? store.lastGoodContent), [store.texts, store.content, store.lastGoodContent]);
  const experienceInfo = useMemo(() => {
    try { return JSON.parse(store.texts["experience.json"] ?? "null") as { id?: string; title?: string } | null; } catch { return null; }
  }, [store.texts]);
  const visibleSections = useMemo(() => {
    const sections = isExperience ? SECTIONS.filter(s => ["projects", "experience", "data"].includes(s.id)) : SECTIONS.filter(s => s.id !== "experience");
    return sections.filter(s => s.id !== "projects" || source.kind === "preview");
  }, [isExperience, source.kind]);
  const [navQuery, setNavQuery] = useState("");
  const navHits = useMemo(() => searchNav(navQuery, visibleSections), [navQuery, visibleSections]);
  const [navMode, setNavMode] = useState<"simple" | "all">(() => { try { return localStorage.getItem(NAV_MODE_KEY) === "all" ? "all" : "simple"; } catch { return "simple"; } });
  const changeNavMode = (mode: "simple" | "all") => { setNavMode(mode); try { localStorage.setItem(NAV_MODE_KEY, mode); } catch { /* optional */ } };
  const [lastArt, setLastArt] = useState<Section>("assets");
  useEffect(() => { if (ART_SECTIONS.has(section)) setLastArt(section); }, [section]);
  const hiddenCount = useMemo(() => visibleSections.filter(s => !SIMPLE_SECTIONS.has(s.id)).length, [visibleSections]);
  const navGroups = useMemo(() => {
    // simple: only the first-game screens (plus the one open now); the five art screens become one entry「絵と音」
    const shown = visibleSections.filter(s => navMode === "all" || isExperience || SIMPLE_SECTIONS.has(s.id) || s.id === section);
    const collapse = (items: NavItem[]): NavItem[] => {
      const out: NavItem[] = [];
      for (const s of items) {
        if (!ART_SECTIONS.has(s.id)) { out.push(s); continue; }
        if (!out.some(x => x.id === "assets" && x.label === "絵と音")) out.push({ id: "assets", label: "絵と音", icon: Palette });
      }
      return out;
    };
    const groups = SECTION_GROUPS.map(g => ({ label: g.label, items: collapse(g.ids.map(id => shown.find(s => s.id === id)).filter((s): s is NavItem => Boolean(s))) }));
    const rest = shown.filter(s => !SECTION_GROUPS.some(g => g.ids.includes(s.id)));
    return [...groups, { label: "その他", items: rest }].filter(g => g.items.length);
  }, [visibleSections, navMode, section, isExperience]);
  const activeMapId = mapId && editContent?.maps[mapId] ? mapId : editContent?.project.start.mapId ?? null;

  const assetKey = playContent ? JSON.stringify(playContent.assets) : "";
  useEffect(() => {
    if (!playContent) return;
    setImages(loadImages(playContent, asset => source.assetUrl(asset), () => setImageRevision(r => r + 1)));
  }, [assetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const playFrom = useCallback((x: number, y: number) => {
    if (!activeMapId) return;
    setStartAt({ mapId: activeMapId, x, y, nonce: Date.now() });
    setSection("play");
    store.log("info", `${activeMapId} (${x}, ${y}) から試遊を開始します`);
  }, [activeMapId, store]);

  const errors = isExperience ? 0 : store.diagnostics.filter(d => d.severity === "error").length;
  const warnings = isExperience ? 0 : store.diagnostics.length - errors;
  const openFile = (file: string) => { setDataFile(file); setSection("data"); };
  /** 素材の「使っている所」: open that place (a map with the person / thing selected, a screen, or the data file). */
  const goToUse = (nav: AssetNav) => {
    if (nav.section === "data") { openFile(nav.file); return; }
    if (nav.section === "map") {
      const map = editContent?.maps[nav.mapId];
      if (!map) return;
      setMapId(nav.mapId);
      const sel = nav.select;
      const list = sel ? (sel.kind === "npc" ? map.npcs : sel.kind === "entity" ? map.entities : sel.kind === "interactable" ? map.interactables : sel.kind === "portal" ? map.portals : map.regions) as Array<{ id: string; x: number; y: number }> : [];
      const hit = sel ? list.find(o => o.id === sel.id) : undefined;
      setSelection(sel && hit ? { kind: sel.kind, id: sel.id, x: hit.x, y: hit.y } : null);
      setSection("map");
      return;
    }
    setSection(nav.section as Section);
  };

  if (store.status === "loading") return <div className="splash"><Loader2 className="spin" /> プロジェクトを読み込んでいます…</div>;
  if (store.status === "error") return <div className="splash error"><XCircle /> 読み込めません: {store.loadError}</div>;
  if (showStart) return <StartScreen onSample={() => setSampleOk(true)} />;

  return <main className={`studio section-${section} ${findingCode ? "is-finding-code" : ""}`}>
    <CodeFinder active={findingCode} onExit={() => setFindingCode(false)} repoRoot={store.projectInfo.repoRoot} projectDir={store.projectInfo.projectDir} />
    <header className="topbar">
      <div className="brand"><img src={LOGO_URL} alt="" width={26} height={26} /><div><b>RPGシステム工房</b><span>発想をゲームにする工房</span></div></div>
      <div className="project-pill" title={isExperience ? "experience.json" : store.texts["project.json"] ? "project.json" : ""}>
        <span>{playContent?.project.title ?? experienceInfo?.title ?? "（検証エラー）"}</span><code>{playContent?.project.id ?? experienceInfo?.id}</code>
      </div>
      <div className="top-status">
        <span className={`pill ${source.kind === "local" ? "ok" : ""}`}><span className="dot" />{source.kind === "local" ? "ローカルファイル接続" : "ブラウザ版（このブラウザに保存）"}</span>
        {isExperience
          ? <span className="pill ok"><Code2 size={12} />独立作品形式</span>
          : <button className={`pill ${errors ? "error" : warnings ? "warn" : "ok"}`} onClick={() => setSection("checks")} title="データのつながり（会話の指定・フラグ・座標など）を確かめた結果です。押すと一覧を開きます">
            {errors ? <XCircle size={12} /> : warnings ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
            {errors ? `エラー ${errors}` : warnings ? `注意 ${warnings}` : "問題なし"}
          </button>}
        {source.kind === "local" && <span className={`pill ${store.build?.state === "error" ? "error" : store.build?.state === "ready" ? "ok" : ""}`}>
          {store.build?.state === "building" ? <Loader2 size={12} className="spin" /> : null}
          ビルド {store.build?.state === "ready" ? "OK" : store.build?.state === "error" ? "失敗" : store.build?.state === "building" ? "中" : "待機"}
        </span>}
        {(navMode === "all" || findingCode) && <button className={`pill ${findingCode ? "warn" : ""}`} title="画面の部品をクリックすると、その部分を作っているコードの場所を表示（Alt+クリックでもいつでも）" onClick={() => setFindingCode(v => !v)}><Code2 size={12} />{findingCode ? "コードを探す（Escで終了）" : "コードを探す"}</button>}
        <button className="pill" title={store.history.canUndo ? `元に戻す: ${store.history.undoLabel}（Ctrl/⌘+Z）` : "元に戻す（Ctrl/⌘+Z）"} aria-label={store.history.canUndo ? `元に戻す: ${store.history.undoLabel}` : "元に戻す"} disabled={!store.history.canUndo} onClick={() => store.undo()}><Undo2 size={12} /></button>
        <button className="pill" title={store.history.canRedo ? `やり直す: ${store.history.redoLabel}（Ctrl/⌘+Y）` : "やり直す（Ctrl/⌘+Y）"} aria-label={store.history.canRedo ? `やり直す: ${store.history.redoLabel}` : "やり直す"} disabled={!store.history.canRedo} onClick={() => store.redo()}><Redo2 size={12} /></button>
        <button className="pill" title="工房の配色（暗い・明るい・高コントラスト）" onClick={() => setTheme(t => (t === "dark" ? "light" : t === "light" ? "contrast" : "dark"))}>{theme === "dark" ? "配色: 暗い" : theme === "light" ? "配色: 明るい" : "配色: 高コントラスト"}</button>
        <span className={`pill ${store.dirty.size ? "warn" : ""}`} title={[...store.dirty].join("\n")}><Save size={12} />{store.dirty.size ? `保存待ち ${store.dirty.size}` : "保存済み"}</span>
      </div>
    </header>
    {saveFailed && <div className="save-failed-banner" role="alert">
      <b>このブラウザに保存できていません</b>
      <span>空き容量が足りない・プライベートブラウズ・ブラウザの設定などが原因です（{saveFailed}）。今の作品を、ZIPに書き出して手元に残してください。</span>
      <button className="button primary" onClick={() => void exportProjectZip(store).then(r => store.log("ok", `${r.name} を書き出しました`), e => store.log("error", String(e)))}>ZIPに書き出す</button>
    </div>}
    {sampleMode && <div className="sample-banner" role="status">
      <b>{sampleMode === "sample" ? "見本（お手本・テスト用）を開いています" : "見本のコピーを編集しています（テスト用）"}</b>
      <span>{sampleMode === "sample" ? "あなたの作品ではありません。書き換えると「見本のコピー」として別に保存されます。" : "見本から作ったコピーです。自分の作品は、空の状態から作るのがおすすめです。"}</span>
      <button className="button" onClick={backToStart}>スタート画面へ（自分の作品を作る）</button>
    </div>}

    <nav className="sidebar" aria-label="機能">
      <label className="nav-search"><Search size={13} /><input value={navQuery} onChange={e => setNavQuery(e.target.value)} placeholder="画面さがし（例: BGM・体験版）" aria-label="画面さがし" /></label>
      {navQuery.trim() ? <div className="nav-hits">
        {navHits.length ? navHits.map((h, i) => <button key={`${h.section}-${i}`} className="section-tab" onClick={() => { setSection(h.section as Section); setNavQuery(""); }}>
          <span>{h.label}{h.detail && <small className="muted"> — {h.detail}</small>}</span>
        </button>) : <p className="muted small">見つかりません。ほかの言葉（例: 曲・絵・会話・売る）でも探せます。</p>}
      </div> : <div className="section-tabs" role="tablist">
        {navGroups.map(g => <div key={g.label} className="nav-group">
          <div className="side-heading">{g.label}</div>
          {g.items.map(s => {
            const art = s.label === "絵と音";
            const active = art ? ART_SECTIONS.has(section) : section === s.id;
            return <button key={art ? "art" : s.id} role="tab" aria-selected={active} className={`section-tab ${active ? "is-active" : ""}`} onClick={() => setSection(art ? lastArt : s.id)} title={art ? "このゲームの素材・キャラや敵を作る・ドット絵・音楽・素材ライブラリ" : undefined}>
              <s.icon size={16} /><span>{s.label}</span>
              {s.id === "checks" && errors > 0 && <span className="count error">{errors}</span>}
            </button>;
          })}
        </div>)}
        {!isExperience && hiddenCount > 0 && <button className="nav-mode" onClick={() => changeNavMode(navMode === "simple" ? "all" : "simple")} title={navMode === "simple" ? "ルール・スキルボード・スクリプト・検証・保存履歴なども並べます" : "はじめのゲーム作りに使う画面だけにします（ほかの画面も「画面さがし」で開けます）"}>
          {navMode === "simple" ? `すべての画面を表示（ほか${hiddenCount}）` : "かんたん表示にする"}
        </button>}
      </div>}
      {editContent && (section === "map" || section === "play") && <div className="map-list">
        <div className="side-heading">マップ</div>
        {editContent.project.maps.map(ref => <button key={ref.id} className={`map-item ${activeMapId === ref.id ? "is-active" : ""}`} onClick={() => { setMapId(ref.id); setSelection(null); if (section === "play") { const m = editContent.maps[ref.id]; if (m) setStartAt({ mapId: ref.id, x: editContent.project.start.mapId === ref.id ? editContent.project.start.x : Math.floor(m.width / 2), y: editContent.project.start.mapId === ref.id ? editContent.project.start.y : Math.floor(m.height / 2), nonce: Date.now() }); } }}>
          <MapIcon size={13} /><span>{ref.title}</span>{editContent.project.start.mapId === ref.id && <span className="tag">開始</span>}{store.dirty.has(ref.path) && <span className="dot amber" />}
        </button>)}
        {section === "map" && <NewMapForm content={editContent} onCreate={(id, title, width, height, fill, dungeon) => {
          const rows = dungeon ? generateDungeon({ width, height, seed: dungeon.seed, floor: fill, wall: dungeon.wall }).rows : Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => (x === 0 || y === 0 || x === width - 1 || y === height - 1) && editContent.tileset.tiles.some(t => t.code === "T") ? "T" : fill).join(""));
          const path = `maps/${id}.json`;
          store.setFileText(path, `${JSON.stringify({ formatVersion: 2, id, title, width, height, rows, npcs: [], portals: [], interactables: [], entities: [] }, null, 2)}\n`);
          store.updateJson<{ maps: Array<{ id: string; path: string; title: string }> }>("project.json", p => { p.maps.push({ id, path, title }); });
          setMapId(id);
          store.log("info", `マップ ${id} を作りました。出入口（portals）でほかのマップとつなげます`);
        }} />}
      </div>}
      {source.kind === "preview" && <ProjectDock store={store} source={source as PreviewSource} onList={() => setSection("projects")} />}
    </nav>

    <section className="workspace">
      {ART_SECTIONS.has(section) && <div className="sub-tabs" role="tablist" aria-label="絵と音">
        {ART_TABS.filter(t => visibleSections.some(s => s.id === t.id)).map(t => <button key={t.id} role="tab" aria-selected={section === t.id} className={`sub-tab ${section === t.id ? "is-active" : ""}`} onClick={() => setSection(t.id)}>{t.label}</button>)}
      </div>}
      <ScreenGuide key={section} section={section} onGo={s => setSection(s as Section)} />
      <ErrorBoundary key={`panel-${section}`} onError={error => store.log("error", `この画面で問題が起きました: ${error.message}`)} fallback={(error, reset) => <div className="panel-crash" role="alert">
        <h3>この画面を表示できませんでした</h3>
        <p className="muted">作ったものはこのブラウザに保存されたままです。ほかの画面は使えます。念のため、今の作品をZIPに書き出しておくと安心です。</p>
        <code className="small">{error.message}</code>
        <div className="row">
          <button className="primary" onClick={reset}>もう一度表示する</button>
          <button onClick={() => setSection("idea")}>発想の画面へ</button>
          {source.kind === "preview" && <button onClick={() => void exportProjectZip(store).then(r => store.log("ok", `${r.name} を書き出しました`), e => store.log("error", String(e)))}>作品をZIPに書き出す</button>}
          <button onClick={() => location.reload()}>読み込み直す</button>
        </div>
      </div>}>
      {section === "idea" && <IdeaPanel store={store} content={playContent} onGo={s => setSection(s as Section)} />}
      {section === "experience" && isExperience && <ExperiencePanel store={store} source={source} />}
      {section === "story" && playContent && <StoryPanel store={store} content={playContent} onOpenFile={openFile} />}
      {section === "rules" && playContent && <RulesPanel store={store} content={playContent} />}
      {section === "database" && playContent && <DatabasePanel store={store} content={playContent} onOpenFile={openFile} />}
      {section === "scripts" && playContent && <ScriptsPanel store={store} content={playContent} />}
      {section === "library" && playContent && <LibraryPanel store={store} content={playContent} />}
      {section === "pixel" && playContent && <PixelEditor store={store} content={playContent} images={images} />}
      {section === "map" && editContent && activeMapId && <div className="map-workspace">
        <MapEditor store={store} content={editContent} mapId={activeMapId} images={images} imageRevision={imageRevision} selection={selection} onSelect={setSelection} onPlayFrom={playFrom} />
        <aside className="inspector-pane"><Inspector store={store} content={editContent} mapId={activeMapId} selection={selection} onSelect={setSelection} onPlayFrom={playFrom} onOpenFile={openFile} /></aside>
      </div>}
      {section === "play" && playContent && <PlayPanel store={store} content={playContent} stale={!store.content} systems={store.systems} systemsVersion={store.systemsVersion} source={source} startAt={startAt} startState={playState} />}
      {section === "data" && <DataPanel store={store} diagnostics={isExperience ? [] : store.diagnostics} file={dataFile} onFile={setDataFile} />}
      {section === "assets" && playContent && <AssetsPanel store={store} content={playContent} images={images} onGo={goToUse} />}
      {section === "world" && playContent && <WorldPanel content={playContent} onOpenMap={id => { setMapId(id); setSelection(null); setSection("map"); }} />}
      {section === "chat" && <ChatPanel store={store} />}
      {section === "character" && playContent && <AssetMakerPanel store={store} content={playContent} />}
      {section === "projects" && source.kind === "preview" && <BrowserPanel store={store} source={source as PreviewSource} />}
      {section === "help" && playContent && <HelpPanel store={store} content={playContent} />}
      {section === "skills" && playContent && <SkillBoardPanel store={store} content={playContent} />}
      {section === "song" && playContent && <MusicPanel store={store} content={playContent} />}
      {section === "tutorial" && playContent && <TutorialPanel store={store} content={playContent} onGo={s => setSection(s as Section)} />}
      {section === "search" && <SearchPanel store={store} onOpenFile={openFile} />}
      {section === "history" && <HistoryPanel store={store} source={source} />}
      {section === "checks" && <ChecksPanel store={store} diagnostics={store.diagnostics} onOpenFile={openFile} onGo={goToUse} onPlayState={st => { setPlayState({ state: st, nonce: Date.now() }); setSection("play"); }} />}
      {!editContent && !isExperience && section !== "data" && section !== "checks" && section !== "chat" && section !== "projects" && <div className="empty">プロジェクトが一度も検証を通っていません。「検証」と「データ」で問題を直してください。</div>}
      </ErrorBoundary>
    </section>

    <footer className={`console ${consoleOpen ? "is-open" : ""}`}>
      <button className="console-toggle" onClick={() => setConsoleOpen(o => !o)}>
        {consoleOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />} ログ
        <span className="muted small">{consoleOpen ? `${store.logs.length}件` : store.logs[0]?.text}</span>
      </button>
      {consoleOpen && <ol className="log-list">{store.logs.slice(0, 40).map(entry => <li key={entry.id} className={entry.level}><time>{entry.at.toLocaleTimeString("ja-JP")}</time>{entry.text}</li>)}</ol>}
    </footer>

    {store.conflicts[0] && <ConflictDialog key={store.conflicts[0].path} conflict={store.conflicts[0]} onResolve={choice => void store.resolveConflict(store.conflicts[0]!.path, choice)} />}
  </main>;
}

function NewMapForm({ content, onCreate }: { content: GameContent; onCreate: (id: string, title: string, width: number, height: number, fill: string, dungeon?: { seed: number; wall: string }) => void }) {
  const [dungeon, setDungeon] = useState(false);
  const walls = content.tileset.tiles.filter(t => !t.passable);
  const [wall, setWall] = useState(walls[0]?.code ?? "#");
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 100000));
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [title, setTitle] = useState("");
  const [size, setSize] = useState({ w: 20, h: 14 });
  const passable = content.tileset.tiles.filter(t => t.passable);
  const [fill, setFill] = useState(passable[0]?.code ?? ".");
  const taken = new Set(content.project.maps.map(m => m.id));
  // the ID is made from the name unless the creator types one
  const autoValue = autoId(title, "map", x => taken.has(x));
  const useId = id || autoValue;
  const valid = /^[a-z0-9][a-z0-9-]{0,40}$/.test(useId) && !taken.has(useId) && title.trim() && size.w >= 5 && size.h >= 5 && size.w <= 200 && size.h <= 200;
  if (!open) return <button className="button new-map" onClick={() => setOpen(true)}><Plus size={13} />新しいマップ</button>;
  return <div className="new-map-form">
    <input placeholder="名前（例: 東の湖）" value={title} onChange={e => setTitle(e.target.value)} aria-label="マップの名前" />
    <details className="id-details"><summary>ID: <code>{useId}</code>{id ? "" : "（名前から自動）"}</summary>
      <input placeholder={autoValue} value={id} onChange={e => setId(e.target.value.toLowerCase())} aria-label="ID（自分で決める）" />
    </details>
    {taken.has(id) && <span className="field-error">そのIDは使われています</span>}
    <div className="field-row"><input type="number" min={5} max={200} value={size.w} onChange={e => setSize({ ...size, w: Number(e.target.value) })} /><span>×</span><input type="number" min={5} max={200} value={size.h} onChange={e => setSize({ ...size, h: Number(e.target.value) })} /></div>
    <select value={fill} onChange={e => setFill(e.target.value)} title="床">{passable.map(t => <option key={t.code} value={t.code}>{t.code} {t.name}</option>)}</select>
    <label className="check small"><input type="checkbox" checked={dungeon} onChange={e => setDungeon(e.target.checked)} /> 部屋と通路のダンジョンを自動生成</label>
    {dungeon && <div className="field-row">
      <select value={wall} onChange={e => setWall(e.target.value)} title="壁">{walls.map(t => <option key={t.code} value={t.code}>壁 {t.code} {t.name}</option>)}</select>
      <input type="number" value={seed} onChange={e => setSeed(Number(e.target.value) || 1)} title="シード（同じ数なら同じ形）" style={{ width: "6em" }} />
    </div>}
    <div className="field-row"><button className="button primary" disabled={!valid || (dungeon && (size.w < 10 || size.h < 8))} onClick={() => { onCreate(useId, title.trim(), size.w, size.h, fill, dungeon ? { seed, wall } : undefined); setOpen(false); setId(""); setTitle(""); }}>作る</button><button className="button" onClick={() => setOpen(false)}>やめる</button></div>
  </div>;
}
