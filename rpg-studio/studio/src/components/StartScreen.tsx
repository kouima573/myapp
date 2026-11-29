import { useEffect, useRef, useState } from "react";
import { LOGO_URL } from "../lib/logo";
import { BookOpen, Code2, Dices, FolderOpen, Gamepad2, HardDrive, Lightbulb, MessagesSquare, Play, Plus, Search, Upload } from "lucide-react";
import { askPersistent, freeId, listProjects, putProject, setCurrentProjectId, type BrowserProject } from "../lib/browserProjects";
import { IMPORT_ACCEPTS, importGameZip, openShowcaseProject, SHOWCASE } from "../lib/importGame";
import { blankProject } from "../lib/blank";
import { blankExperience } from "../lib/blankExperience";
import { sampleProjectTexts } from "../lib/source";
import SaveInfo from "./SaveInfo";
import InstallCard from "./InstallCard";
import { FILE_MODE } from "virtual:file-bundle";

/** Session flag: the person chose to look at the bundled sample (so the start screen is not shown again in this tab). */
export const SAMPLE_CHOSEN_KEY = "rpg-studio:sample-chosen";
/** Section to open after creating / opening a project from the start screen. */
export const OPEN_SECTION_KEY = "rpg-studio:open-section";

const session = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* private mode */ } },
};
export const sampleChosen = () => session.get(SAMPLE_CHOSEN_KEY) === "1";
export function backToStart() { session.set(SAMPLE_CHOSEN_KEY, null); setCurrentProjectId(null); location.reload(); }
export function takeOpenSection(): string | null { const v = session.get(OPEN_SECTION_KEY); session.set(OPEN_SECTION_KEY, null); return v; }

const formatOf = (p: BrowserProject) => (p.texts["experience.json"] === undefined ? "RPG" : "独立作品");

/** Starting points for the idea box (original ideas; click to fill, then change freely). */
const IDEA_EXAMPLES = [
  "夜だけ開く郵便局で、町の人に手紙を届ける",
  "眠るたびに同じ一日に戻る村で、消えた祭りの理由を探す",
  "育てた植物と一緒に、枯れた森を取り戻す",
  "小さな宿屋を切り盛りしながら、泊まり客の秘密を知る",
  "嘘をつくと道が増える迷宮から、仲間と抜け出す",
  "時間をお金にして買い物する町で、借りた時間を返す",
];

/**
 * ブラウザ版の最初の画面: 新しく作る／続きから／見本で試す（お手本・テスト用）／作ったゲームを取り込む（ZIP）。
 * 見本は自分の作品ではないことを、ここではっきり分ける。
 */
export default function StartScreen({ onSample }: { onSample: () => void }) {
  const [title, setTitle] = useState("");
  const [idea, setIdea] = useState("");
  const [projects, setProjects] = useState<BrowserProject[] | null>(null);
  const [busy, setBusy] = useState("");
  const zipInput = useRef<HTMLInputElement>(null);
  useEffect(() => { listProjects().then(setProjects, () => setProjects([])); }, []);

  const open = (id: string, section?: string) => { if (section) session.set(OPEN_SECTION_KEY, section); setCurrentProjectId(id); location.reload(); };
  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label);
    try { await job(); } catch (error) { window.alert(`${label}できませんでした:\n${error instanceof Error ? error.message : String(error)}`); }
    finally { setBusy(""); }
  };
  const createGame = (section: string) => run("新しいゲームを作る", async () => {
    const name = title.trim() || "わたしのゲーム";
    const id = await freeId("my-game");
    const now = new Date().toISOString();
    await putProject({ id, title: name, origin: "blank", texts: blankProject(sampleProjectTexts(), { id, title: name, idea }), files: {}, createdAt: now, updatedAt: now });
    void askPersistent();
    open(id, section);
  });
  const createExperience = () => run("独立作品を作る", async () => {
    const project = await blankExperience(title);
    await putProject(project);
    void askPersistent();
    open(project.id, "experience");
  });
  const openShowcase = (section = "map") => run("見本作を開く", async () => { open(await openShowcaseProject(), section); });
  const importZip = (file: File) => run("作ったゲームの取り込み", async () => {
    const { id } = await importGameZip(file);
    open(id);
  });

  return <main className="start-screen">
    <header className="start-head">
      <img src={LOGO_URL} alt="" width={40} height={40} />
      <div><h1>RPGシステム工房</h1><p className="muted">思いついたものを、ゲームにする。作ったものは、このブラウザに自動で保存されます。</p></div>
    </header>

    <InstallCard compact />

    <section className="start-card primary start-idea">
      <h2><Lightbulb size={18} /> どんなゲームを作りたい？</h2>
      <p className="muted small">ひとことで大丈夫です。書いた言葉から、使える部品（鍵のかかった扉・お店・仲間・推理・育成…）を工房が探します。まだ決まっていなくても始められます。</p>
      <textarea className="start-idea-text" rows={3} value={idea} onChange={e => setIdea(e.target.value)} placeholder="例: 夜だけ開く郵便局で、町の人に手紙を届ける" />
      <div className="chips start-examples"><span className="muted small">例（押すと入ります。あとで好きに変えてください）:</span>{IDEA_EXAMPLES.map(e => <button key={e} className="chip" onClick={() => setIdea(e)}>{e}</button>)}</div>
      <label className="start-title">作品の名前（あとで変えられます）<input value={title} onChange={e => setTitle(e.target.value)} placeholder="わたしのゲーム" /></label>
      <div className="row start-idea-actions">
        <button className="button primary start-go" disabled={Boolean(busy)} onClick={() => void createGame("idea")}><Lightbulb size={15} /> {idea.trim() ? "この発想で作りはじめる" : "発想ノートから始める"}</button>
        {!idea.trim() && <button className="button" disabled={Boolean(busy)} onClick={() => void createGame("idea")}><Dices size={14} /> まだ決まっていない（発想ガチャで考える）</button>}
      </div>
      {busy && <p className="muted small">{busy}…</p>}
    </section>

    <section className="start-card">
      <h2><Plus size={18} /> 作り方を選んで始める</h2>
      <p className="muted small">上に発想を書いてから選ぶと、その発想も一緒に入ります。</p>
      <div className="start-choices">
        <button className="start-choice" disabled={Boolean(busy)} onClick={() => void createGame("tutorial")}>
          <Gamepad2 size={20} /><b>RPGの形から作る</b><span>マップを歩いて、話して、戦うゲーム。空の舞台から始めます（「はじめての5分」が開きます）</span>
        </button>
        <button className="start-choice" disabled={Boolean(busy)} onClick={() => void createGame("chat")}>
          <MessagesSquare size={20} /><b>チャットのAIと作る</b><span>ChatGPT・Claude などに相談しながら、短いRPGを作ります（「チャットで作る」が開きます）</span>
        </button>
        <button className="start-choice" disabled={Boolean(busy)} onClick={() => void createExperience()}>
          <Code2 size={20} /><b>独立作品を作る</b><span>RPGの形にしばられない、ミニゲーム・パズル・体験もの</span>
        </button>
      </div>
    </section>

    <section className="start-card">
      <h2><FolderOpen size={18} /> 続きから・作ったゲームを取り込む</h2>
      {projects === null ? <p className="muted small">読み込み中…</p> : projects.length === 0 ? <p className="muted small">このブラウザに保存した作品はまだありません。</p>
        : <ul className="start-list">{projects.map(p => <li key={p.id}><button onClick={() => open(p.id)}>
          <b>{p.title}</b><span className="muted small">{formatOf(p)}{p.origin === "sample" ? "・見本のコピー" : ""}・{new Date(p.updatedAt).toLocaleString("ja-JP")}</span>
        </button></li>)}</ul>}
      <button className="button" title={`${IMPORT_ACCEPTS}を、このブラウザの作品として取り込みます。同じ作品があっても上書きしません`} onClick={() => zipInput.current?.click()}><Upload size={13} /> 作ったゲームを取り込む（ZIP）</button>
      <p className="muted small">ほかのブラウザ・PCで書き出したプロジェクトのZIPや、完成済みのHTMLゲームのZIPを開けます。編集中も、左の欄のいちばん下からいつでも取り込めます。</p>
      <input ref={zipInput} type="file" accept=".zip,application/zip" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importZip(f); }} />
    </section>

    <section className="start-card">
      <h2><HardDrive size={18} /> 作ったものの保存について</h2>
      <SaveInfo compact />
    </section>

    <section className="start-card sample showcase">
      <h2><BookOpen size={18} /> 見本作: {SHOWCASE.title}（推理ゲーム）</h2>
      <p className="small">この工房だけで作った、霧の廃駅を夜明けまでに調べる推理ゲームです。明かりと闇・雨と霧・時計・推理対決・10の結末まで入っています。遊んでから中を開くと、マップ・会話・演出・自動テストがどう作ってあるかを見られます。<b>あなたの作品ではありません</b>（開くと「見本のコピー」として別に入ります）。</p>
      <div className="row">
        {FILE_MODE
          ? <button className="button primary" disabled={Boolean(busy)} onClick={() => void openShowcase("play")}><Play size={14} /> 遊ぶ（30分〜1時間ほど）</button>
          : <a className="button primary" href={SHOWCASE.play} target="_blank" rel="noopener"><Play size={14} /> 遊ぶ（30分〜1時間ほど）</a>}
        <button className="button" disabled={Boolean(busy)} onClick={() => void openShowcase("map")}><Search size={14} /> 工房で中を見る</button>
      </div>
    </section>

    <section className="start-card sample">
      <h2><BookOpen size={18} /> 見本で試す（お手本・テスト用）</h2>
      <p className="small">工房の機能を試すための、できあがった短いRPGです。<b>あなたの作品ではありません</b>。中を見て、どこに何があるかを知るのに使ってください。見本を書き換えると「見本のコピー」として別に保存され、見本そのものは変わりません。</p>
      <div className="row">
        <button className="button" onClick={() => { session.set(SAMPLE_CHOSEN_KEY, "1"); onSample(); }}>見本を開く</button>
        {!FILE_MODE && <a className="button" href="../play/" target="_blank" rel="noopener">見本を遊んでみる</a>}
      </div>
    </section>
    <p className="muted small start-foot">PC に開発環境を入れると、手元の工房（<code>pnpm studio</code>）で独自のコードを書いたり、大きな作品を作ったりできます。</p>
  </main>;
}
