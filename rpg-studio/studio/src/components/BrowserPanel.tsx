import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCopy, Download, ExternalLink, FileText, FolderOpen, FolderPlus, Gamepad2, Trash2, Upload, HardDrive, Code2 } from "lucide-react";
import { deleteProject, listProjects, putProject, setCurrentProjectId, freeId, askPersistent, type BrowserProject } from "../lib/browserProjects";
import { download, playableZip } from "../lib/browserExport";
import { daysWords, exportProjectZip } from "../lib/backup";
import { IMPORT_ACCEPTS, importGameZip } from "../lib/importGame";
import { blankProject } from "../lib/blank";
import { blankExperience } from "../lib/blankExperience";
import { sampleProjectTexts, type PreviewSource } from "../lib/source";
import type { ProjectStore } from "../lib/useProject";
import PanelIntro from "./PanelIntro";

type PlatformId = "itch" | "plicy" | "pages" | "booth" | "freem" | "unityroom";
type Platform = { id: PlatformId; name: string; status: string; tone: "ready" | "check" | "other"; url: string; source: string; summary: string; steps: string[] };
const PLATFORMS: Platform[] = [
  { id: "itch", name: "itch.io", status: "このZIPで公開しやすい", tone: "ready", url: "https://itch.io/game/new", source: "https://itch.io/docs/creators/html5", summary: "HTML5ゲームとしてZIPを登録します。ZIP直下の index.html から起動する形式です。", steps: ["新しい作品ページを作り、種類で HTML を選ぶ", "遊べる形のZIPをアップロードする", "埋め込みサイズを設定し、プレビューで起動確認する"] },
  { id: "plicy", name: "PLiCy", status: "HTML5投稿の候補", tone: "check", url: "https://plicy.net/", source: "https://plicy.net/ToolFAQ/HTML5", summary: "HTML5作品をZIPで投稿できます。変換とテストプレイが終わるまで少し待ち、公開設定とサムネイルを確認します。", steps: ["ZIPを投稿し、サイト側の変換完了を待つ", "作品情報を設定してテストプレイする", "サムネイルを撮影して公開状態を確認する"] },
  { id: "pages", name: "Cloudflare Pages", status: "サイト公開の候補", tone: "check", url: "https://dash.cloudflare.com/", source: "https://developers.cloudflare.com/pages/get-started/direct-upload/", summary: "ZIPを展開し、index.html・game.js・data/ を含むフォルダーを静的サイトとして公開します。", steps: ["ZIPを展開する", "展開したフォルダーに index.html と game.js があることを確認する", "Pages の Direct Upload でフォルダーをアップロードする"] },
  { id: "booth", name: "BOOTH", status: "ダウンロード頒布向け", tone: "other", url: "https://booth.pm/guide", source: "https://booth.pm/guide", summary: "デジタル商品の頒布先です。今のZIPはブラウザ向けなので、購入者が迷わず起動できる説明を商品に添えてください。", steps: ["ダウンロード商品を作成する", "商品画像・説明・価格などを設定する", "起動方法と素材クレジットを商品説明にも記載する"] },
  { id: "freem", name: "ふりーむ！", status: "現在の形式は対象外", tone: "other", url: "https://www.freem.ne.jp/special/project/24", source: "https://www.freem.ne.jp/special/project/24", summary: "公式案内ではブラウザ投稿の対応制作ツールが限られています。RPGシステム工房の出力形式はその対象に含まれていません。", steps: ["別の対応ツールで出力した場合に投稿を検討する", "対応ツールと投稿条件を公式案内で再確認する"] },
  { id: "unityroom", name: "unityroom", status: "Unity出力が必要", tone: "other", url: "https://help.unityroom.com/2e9dc3ed5de9803ab110fe3b05138bd5", source: "https://help.unityroom.com/2e9dc3ed5de9803ab110fe3b05138bd5", summary: "投稿にはUnity製のWebGLコンテンツが必要です。現在のRPGシステム工房のHTML5 ZIPとは出力形式が異なります。", steps: ["UnityでWebGL用にビルドした作品を用意する", "公式の投稿手順に沿って作品を登録する"] },
];
type ListingDraft = { description: string; playTime: string; tags: string; notes: string; controls: string };
type PublishCheckId = "zip" | "listing" | "credits" | "images" | "mobile" | "save";
const PUBLISH_CHECKS: Array<{ id: PublishCheckId; text: string; automatic?: boolean }> = [
  { id: "zip", text: "公開ZIPを生成し、必須ファイルの構成点検に通す", automatic: true },
  { id: "listing", text: "作品紹介・プレイ時間・操作方法を読み直す" },
  { id: "credits", text: "素材の利用条件とクレジットを確認する" },
  { id: "images", text: "サムネイルとスクリーンショットを用意する" },
  { id: "mobile", text: "スマートフォン表示と操作を確認する" },
  { id: "save", text: "セーブ・ロードを一度確認する" },
];
type PublishChecks = Partial<Record<PublishCheckId, boolean>>;
const DEFAULT_DRAFT: ListingDraft = { description: "", playTime: "", tags: "", notes: "", controls: "" };
const projectFormat = (project: BrowserProject) => {
  if (project.texts["experience.json"] === undefined) return "RPG";
  try { return JSON.parse(project.texts["experience.json"]).runtime === "static" ? "独自HTML" : "独立作品"; }
  catch { return "独立作品"; }
};
const makeListing = (title: string, draft: ListingDraft) => [
  draft.description.trim(),
  draft.playTime.trim() ? `プレイ時間の目安: ${draft.playTime.trim()}` : "",
  draft.tags.trim() ? `ジャンル・タグ: ${draft.tags.trim()}` : "",
  draft.controls.trim() ? `操作方法:\n${draft.controls.trim()}` : "",
  draft.notes.trim() ? `注意事項:\n${draft.notes.trim()}` : "",
].filter(Boolean).join("\n\n") || `${title} の紹介文をここに入力してください。`;

/**
 * ブラウザ版の工房（公開サイト）: プロジェクトをこのブラウザに保存し、切り替え・ZIPで書き出し／読み込み・遊べる形で書き出す。
 * PCに何も入れずに、チャットのAI（「チャットで作る」画面）と組み合わせて短編を作れる。
 */
export default function BrowserPanel({ store, source }: { store: ProjectStore; source: PreviewSource }) {
  const [projects, setProjects] = useState<BrowserProject[] | null>(null);
  const [busy, setBusy] = useState("");
  const [title, setTitle] = useState("");
  const [platformId, setPlatformId] = useState<PlatformId>("itch");
  const [copied, setCopied] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const isExperience = store.texts["experience.json"] !== undefined;
  const projectInfo = useMemo(() => { try { return JSON.parse(store.texts[store.texts["experience.json"] !== undefined ? "experience.json" : "project.json"] ?? "{}") as { id?: string; title?: string; runtime?: string; build?: { command?: string; outputDir?: string }; titleScreen?: { subtitle?: string } }; } catch { return {}; } }, [store.texts]);
  const draftKey = `rpg-studio:publish:${projectInfo.id ?? source.project?.id ?? "sample"}`;
  const checklistKey = `rpg-studio:publish-checklist:${projectInfo.id ?? source.project?.id ?? "sample"}:${platformId}`;
  const [draft, setDraft] = useState<ListingDraft>(() => {
    try { return { ...DEFAULT_DRAFT, description: projectInfo.titleScreen?.subtitle ?? "", ...(JSON.parse(localStorage.getItem(draftKey) ?? "{}") as Partial<ListingDraft>) }; } catch { return { ...DEFAULT_DRAFT, description: projectInfo.titleScreen?.subtitle ?? "" }; }
  });
  const [publishChecks, setPublishChecks] = useState<PublishChecks>(() => {
    try { return JSON.parse(localStorage.getItem(checklistKey) ?? "{}"); } catch { return {}; }
  });
  const previousTexts = useRef(store.texts);
  useEffect(() => { try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* optional browser storage */ } }, [draftKey, draft]);
  useEffect(() => {
    try { setPublishChecks(JSON.parse(localStorage.getItem(checklistKey) ?? "{}")); } catch { setPublishChecks({}); }
  }, [checklistKey]);
  useEffect(() => { try { localStorage.setItem(checklistKey, JSON.stringify(publishChecks)); } catch { /* checklist is optional */ } }, [checklistKey, publishChecks]);
  useEffect(() => {
    if (previousTexts.current !== store.texts) {
      previousTexts.current = store.texts;
      setPublishChecks(current => current.zip ? { ...current, zip: false } : current);
    }
  }, [store.texts]);
  const platform = PLATFORMS.find(item => item.id === platformId)!;
  const gameTitle = projectInfo.title?.trim() || source.project?.title || "タイトル未設定";
  const isStaticSite = isExperience && projectInfo.runtime === "static";
  const staticOutputPath = projectInfo.build ? `${projectInfo.build.outputDir ?? "dist"}/index.html` : "";
  const staticOutputReady = !projectInfo.build || store.texts[staticOutputPath] !== undefined || source.project?.files[staticOutputPath] !== undefined;
  const platformSummary = isStaticSite && platform.id === "pages" ? "完成済みサイトZIPを展開し、index.htmlと相対ファイルを含むフォルダーを静的サイトとして公開します。" : platform.summary;
  const platformSteps = isStaticSite && platform.id === "pages"
    ? ["サイトZIPを展開する", "index.html と同じ階層にあるファイル・フォルダー構成を保つ", "Pages の Direct Upload で展開したサイトをアップロードする"]
    : platform.steps;

  const refresh = () => { listProjects().then(setProjects, error => { setProjects([]); store.log("error", String(error instanceof Error ? error.message : error)); }); };
  useEffect(refresh, [store]);

  const open = (id: string | null) => { setCurrentProjectId(id); location.reload(); };
  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label);
    try { await job(); } catch (error) { store.log("error", `${label}: ${error instanceof Error ? error.message : String(error)}`); window.alert(`${label}できませんでした:\n${error instanceof Error ? error.message : String(error)}`); }
    finally { setBusy(""); }
  };

  const createBlank = () => run("新しいゲームを作成", async () => {
    const name = title.trim() || "わたしのゲーム";
    const id = await freeId("my-game");
    const now = new Date().toISOString();
    await putProject({ id, title: name, origin: "blank", texts: blankProject(sampleProjectTexts(), { id, title: name }), files: {}, createdAt: now, updatedAt: now });
    void askPersistent();
    open(id);
  });
  const createBlankExperience = () => run("独立作品を作成", async () => {
    const project = await blankExperience(title);
    await putProject(project);
    void askPersistent();
    open(project.id);
  });
  const createBlankStaticExperience = () => run("独自HTML（静的サイト）作品を作成", async () => {
    const project = await blankExperience(title, "static");
    await putProject(project);
    void askPersistent();
    open(project.id);
  });
  const importZip = (file: File) => run("作ったゲームの取り込み", async () => {
    const { id } = await importGameZip(file);
    open(id);
  });
  const exportProject = () => run("プロジェクトの書き出し", async () => {
    const { name, missing } = await exportProjectZip(store);
    store.log(missing.length ? "warn" : "ok", missing.length ? `書き出しました。見つからない素材: ${missing.join(", ")}` : `${name} を書き出しました（手元の工房・Codex・Claude Code でそのまま開けます）`);
  });
  const exportPlayable = () => run("遊べる形での書き出し", async () => {
    const { bytes, name, files, totalBytes } = await playableZip(store.texts, source.project, source.codeIsSample());
    download(name, bytes);
    setPublishChecks(current => ({ ...current, zip: true }));
    store.log("ok", `${name} を書き出しました。${files}ファイル・素材込み ${Math.ceil(totalBytes / 1024)}KB。ZIPを展開して必須ファイルと重複を点検済みです`);
  });
  const exportDemo = () => run("体験版の書き出し", async () => {
    const { bytes, name, files, totalBytes } = await playableZip(store.texts, source.project, source.codeIsSample(), { demo: true });
    download(name, bytes);
    setPublishChecks(current => ({ ...current, zip: true }));
    store.log("ok", `${name} を書き出しました。${files}ファイル・素材込み ${Math.ceil(totalBytes / 1024)}KB。ZIPを展開して必須ファイルと重複を点検済みです`);
  });
  const copyListing = () => run("投稿文のコピー", async () => {
    await navigator.clipboard.writeText(makeListing(gameTitle, draft));
    setCopied("投稿文をコピーしました");
    window.setTimeout(() => setCopied(""), 2500);
  });
  const exportNotes = () => run("投稿準備メモの書き出し", async () => {
    const listing = makeListing(gameTitle, draft);
    const checklist = PUBLISH_CHECKS.map(item => `- [${publishChecks[item.id] ? "x" : " "}] ${item.text}`).join("\n");
    const buildHint = isExperience ? (projectInfo.runtime === "static" ? (projectInfo.build ? "このブラウザでは設定コマンドを実行しません。既存の成果物だけをZIPに含めます。未ビルドの場合は、ローカルCLIで `pnpm rpg build --project <プロジェクトフォルダー> --run-project-build --zip` を実行してください。" : "完成済み静的サイトのZIPは、ファイルを変換せずブラウザ内でまとめられます。") : "状態遷移型の独立作品ZIPはブラウザ内で作成できます。") : "独自RPGコードを追加したプロジェクトは、手元の工房で `pnpm rpg build --project <プロジェクトフォルダー> --zip` を使ってください。";
    const packageLabel = isStaticSite ? "配布用サイトZIP" : "ゲームZIP";
    const notes = `# ${gameTitle} — 公開準備メモ\n\n投稿先: ${platform.name}\n公式ページ: ${platform.url}\n準備日: ${new Date().toLocaleDateString("ja-JP")}\n\n## 作品ページに使う文面\n\n### タイトル\n${gameTitle}\n\n### 紹介文・操作方法\n${listing}\n\n## この投稿先での手順\n\n${platformSteps.map((step, index) => `${index + 1}. ${step}`).join("\n")}\n\n## 公開前チェック（${PUBLISH_CHECKS.filter(item => publishChecks[item.id]).length}/${PUBLISH_CHECKS.length}）\n\n${checklist}\n\n${packageLabel}は「${packageLabel}を作る」から作成してください。${buildHint}\n`;
    const slug = projectInfo.id ?? source.project?.id ?? "game";
    download(`${slug}-publish-notes.md`, new TextEncoder().encode(notes), "text/markdown;charset=utf-8");
    store.log("ok", `${slug}-publish-notes.md を書き出しました`);
  });
  const remove = (p: BrowserProject) => run("削除", async () => {
    if (!window.confirm(`「${p.title}」をこのブラウザから消します。元に戻せません。\n（必要なら先に「ZIPで書き出す」で保存してください）`)) return;
    await deleteProject(p.id);
    if (source.project?.id === p.id) open(null); else refresh();
  });

  const current = source.project;
  return <div className="panel-page browser-panel">
    <h2><HardDrive size={18} /> 作品の一覧・取り込み・公開（ブラウザ版）</h2>
    <PanelIntro>作ったゲームは<b>このブラウザの中</b>に自動で保存されます（別のブラウザやPCには引き継がれません）。大事なものはときどき「ZIPに書き出す」で手元に残してください。ChatGPT などと作るときは「チャットで作る」画面を使います。</PanelIntro>
    <nav className="browser-toc small" aria-label="この画面の中">
      {([["bp-import", "作ったゲームを取り込む"], ["bp-current", "いま開いている作品"], ["bp-list", "保存している作品"], ["bp-new", "新しく始める"], ["bp-publish", "公開準備"]] as const).map(([id, label]) =>
        <button key={id} className="link-button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}>{label}</button>)}
    </nav>

    <section id="bp-import" className={`browser-import ${dropping ? "is-over" : ""}`}
      onDragOver={e => { if (!Array.from(e.dataTransfer.types).includes("Files")) return; e.preventDefault(); setDropping(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false); }}
      onDrop={e => { if (!Array.from(e.dataTransfer.types).includes("Files")) return; e.preventDefault(); setDropping(false); const f = e.dataTransfer.files[0]; if (f && !busy) void importZip(f); }}>
      <h3><Upload size={15} /> 作ったゲームを取り込む</h3>
      <p className="small">{IMPORT_ACCEPTS}を選ぶと、このブラウザの作品として入り、そのまま開きます。ZIPをこの枠に落としても取り込めます。</p>
      <div className="row">
        <button className="primary" disabled={!!busy} onClick={() => fileInput.current?.click()}><Upload size={13} /> ZIPを選んで取り込む</button>
        <input ref={fileInput} type="file" accept=".zip,application/zip" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importZip(f); }} />
        {busy && <span className="muted small">{busy}中…</span>}
      </div>
      <ul className="muted small">
        <li>同じ作品がすでにあっても上書きしません。別の作品（IDの後ろに -2 などが付く）として入ります。</li>
        <li>完成済みのHTMLゲームは「独自HTML（静的サイト）」の作品として入ります。ブラウザ版は、ZIPの中の設定コマンド（ビルド）を実行しません。</li>
        <li>左の欄のいちばん下の「作ったゲームを取り込む」からも、いつでも取り込めます。</li>
      </ul>
    </section>

    <section id="bp-current">
      <h3>いま開いている作品</h3>
      <p><b>{current ? current.title : "見本（まだ保存していません）"}</b>{current ? <span className="muted small">　ID: {current.id}・最終保存 {new Date(current.updatedAt).toLocaleString()}・ZIPに書き出したのは{current.exportedAt ? daysWords(current.exportedAt) : "まだ"}</span> : <span className="muted small">　編集すると、自動でこのブラウザにコピーが保存されます</span>}</p>
      <div className="row">
        <button disabled={!!busy} onClick={() => void exportProject()}><Download size={13} /> プロジェクトをZIPで書き出す</button>
        {busy && <span className="muted small">{busy}中…</span>}
      </div>
      <p className="muted small">公開用のゲームZIPと投稿文は、下の「公開準備」で作成できます。「プロジェクト」は作りかけのデータ一式で、ほかのブラウザでの読み込みや、手元の工房・Codex・Claude Code での続きに使います。</p>
    </section>

    <section id="bp-list">
      <h3>このブラウザに保存している作品</h3>
      {projects === null ? <p className="muted">読み込み中…</p> : !projects.length ? <p className="muted">まだありません。</p> :
        <ul className="browser-projects">
          {projects.map(p => <li key={p.id} className={current?.id === p.id ? "is-current" : ""}>
            <div><b>{p.title}</b> <span className="tag">{projectFormat(p)}</span>{p.origin === "import" && <span className="tag" title="ZIPから取り込んだ作品">取り込み</span>} <code>{p.id}</code> <span className="muted small">{new Date(p.updatedAt).toLocaleString()}</span></div>
            <div className="row">
              {current?.id !== p.id && <button onClick={() => open(p.id)}><FolderOpen size={13} /> 開く</button>}
              {current?.id === p.id && <span className="tag">開いています</span>}
              <button className="icon-button" title="このブラウザから消す" onClick={() => void remove(p)}><Trash2 size={13} /></button>
            </div>
          </li>)}
        </ul>}
    </section>
    <section id="bp-new">
      <h3>新しく始める</h3>
      <div className="row">
        <input value={title} placeholder="作品名" onChange={e => setTitle(e.target.value)} aria-label="新しい作品の名前" />
        <button disabled={!!busy} onClick={() => void createBlank()}><FolderPlus size={13} /> 空のRPG土台を作る</button>
        <button disabled={!!busy} onClick={() => void createBlankExperience()}><Code2 size={13} /> 独立作品を作る</button>
        <button disabled={!!busy} onClick={() => void createBlankStaticExperience()}><Code2 size={13} /> 独自HTML（静的サイト）を作る</button>
        <button disabled={!!busy} onClick={() => open(null)}><FolderOpen size={13} /> 見本を開く</button>
      </div>
      <p className="muted small">RPG・状態遷移型（TypeScriptで状態・入力・画面を自由に書く）・独自HTML（静的サイト）から選べます。物語・遊び方・ジャンルを自動では決めません。</p>
    </section>

    <section id="bp-publish" className="publish-assistant">
      <div className="publish-heading"><div><h3><Upload size={15} /> 公開準備</h3><p className="muted small">投稿先に合わせて手順を確認し、ゲームZIPと作品ページ用の文面を用意します。投稿操作やアカウント接続は各サイトで行います。</p></div></div>
      <div className="publish-platforms" role="group" aria-label="投稿先を選択">
        {PLATFORMS.map(item => <button key={item.id} className={`publish-platform ${platformId === item.id ? "is-active" : ""}`} aria-pressed={platformId === item.id} onClick={() => { setPlatformId(item.id); setCopied(""); }}>
          <b>{item.name}</b><span className={`publish-status ${item.tone}`}>{item.status}</span>
        </button>)}
      </div>
      <div className="publish-columns">
        <div className="publish-site">
          <div className="publish-site-heading"><b>{platform.name} に投稿する</b><a href={platform.url} target="_blank" rel="noreferrer">公式ページ <ExternalLink size={12} /></a></div>
          <p>{platformSummary}</p>
          <ol>{platformSteps.map(step => <li key={step}>{step}</li>)}</ol>
          <a className="publish-source" href={platform.source} target="_blank" rel="noreferrer">投稿条件・公式ヘルプを見る <ExternalLink size={11} /></a>
        </div>
        <div className="publish-form">
          <label>作品紹介<textarea rows={3} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} placeholder="どんなゲームか、プレイヤーに伝えたいこと" /></label>
          <div className="publish-form-row">
            <label>プレイ時間の目安<input value={draft.playTime} onChange={e => setDraft({ ...draft, playTime: e.target.value })} placeholder="例: 15〜20分" /></label>
          <label>ジャンル・タグ<input value={draft.tags} onChange={e => setDraft({ ...draft, tags: e.target.value })} placeholder="例: 探索, パズル" /></label>
          </div>
          <label>操作方法<textarea rows={3} value={draft.controls} onChange={e => setDraft({ ...draft, controls: e.target.value })} /></label>
          <label>注意事項・年齢区分<textarea rows={2} value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} placeholder="例: ホラー表現あり、音が出ます" /></label>
          <div className="row">
            <button disabled={!!busy} onClick={() => void copyListing()}><ClipboardCopy size={13} /> 投稿文をコピー</button>
            <button disabled={!!busy} onClick={() => void exportNotes()}><FileText size={13} /> 準備メモを保存</button>
            {copied && <span className="text-green small" role="status">{copied}</span>}
          </div>
        </div>
      </div>
      <div className="publish-checklist">
        <div className="publish-checklist-heading"><b>公開前チェック</b><span className="muted small">{PUBLISH_CHECKS.filter(item => publishChecks[item.id]).length} / {PUBLISH_CHECKS.length} 完了</span></div>
        <ul>{PUBLISH_CHECKS.map(item => <li key={item.id} className={publishChecks[item.id] ? "is-done" : ""}>
          <label><input type="checkbox" checked={Boolean(publishChecks[item.id])} disabled={item.automatic} onChange={event => setPublishChecks(current => ({ ...current, [item.id]: event.target.checked }))} />
            <span>{item.text}{item.automatic && <small>（ゲームZIP作成時に自動確認）</small>}</span>
          </label>
        </li>)}</ul>
      </div>
      <div className="publish-export row">
        <button className="primary" disabled={!!busy || (isStaticSite && !staticOutputReady)} onClick={() => void exportPlayable()}><Gamepad2 size={13} /> {isStaticSite ? "配布用サイトZIPを作る" : "ゲームZIPを作る"}</button>
        {!isExperience && store.content?.project.demo && <button disabled={!!busy} onClick={() => void exportDemo()} title="「検証」画面の「体験版」で決めた所で終わるゲームZIP"><Gamepad2 size={13} /> 体験版ZIPを作る</button>}
        {busy && <span className="muted small">{busy}中…</span>}
        {isExperience && projectInfo.runtime === "static" && <span className="muted small">{projectInfo.build ? `ビルド設定 '${projectInfo.build.command}' は実行せず、${projectInfo.build.outputDir ?? "dist"}/ の既存成果物をZIPに含めます。` : "完成済みサイトのファイルを変換せず、index.html・相対ファイル・素材の台帳を含むZIPにまとめます。"}</span>}
        {isStaticSite && projectInfo.build && !staticOutputReady && <span className="text-amber small">公開用の成果物がまだありません。手元の工房で build.command を確認してから `pnpm rpg build --project &lt;dir&gt; --run-project-build --zip` を実行してください。</span>}
        {isExperience && projectInfo.runtime !== "static" && <span className="muted small">TypeScriptをブラウザ内で変換し、index.html・game.js・素材・CREDITS.mdを含むZIPを作ります。構文確認のみです。型検査はローカルCLIで行えます。</span>}
        {!isExperience && !source.canExportInBrowser() && <span className="text-amber small">独自RPGコードを使っているため、ゲームZIPは手元の工房でビルドしてください。</span>}
        {!isExperience && source.canExportInBrowser() && <span className="muted small">ZIPには index.html・game.js・ゲームデータ・素材・CREDITS.md が入ります。</span>}
      </div>
    </section>

  </div>;
}
