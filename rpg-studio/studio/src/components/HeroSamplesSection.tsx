import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import type { GameContent } from "@rpg/schema";
import { prepareForAiPictures, registerAiPicture } from "../lib/registerGenerated";
import type { ProjectStore } from "../lib/useProject";
import { bundled } from "virtual:file-bundle";

interface HeroSet { id: string; label: string; feature: string; mood: string; suits: string; walk: string; face: string; attack: string }
interface HeroManifest { title: string; note: string; provenance: { source: string; tool: string }; sets: HeroSet[] }

const base = () => new URL("samples/heroes/", document.baseURI).href;
/** A sample picture: from inside the studio (file version) or next to it (site). */
const heroUrl = (file: string) => bundled?.heroes.files[file] ?? `${base()}${file}`;

/** Cycles one row (direction) of a 4×4 sheet in a small canvas. */
function SheetPreview({ src, row, scale = 2, ms }: { src: string; row: number; scale?: number; ms: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const img = new Image();
    let frame = 0, timer = 0;
    img.onload = () => {
      const draw = () => {
        const c = ref.current; if (!c) return;
        const g = c.getContext("2d")!;
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(img, frame * 64, row * 64, 64, 64, 0, 0, 64 * scale, 64 * scale);
        frame = (frame + 1) % 4;
      };
      draw();
      timer = window.setInterval(draw, ms);
    };
    img.src = src;
    return () => window.clearInterval(timer);
  }, [src, row, scale, ms]);
  return <canvas ref={ref} width={64 * scale} height={64 * scale} className="hero-preview" />;
}

/**
 * 画風の見本（主人公）: 同じオリジナルの主人公を画風ごとに描いた見本（歩く絵・顔グラフィック・攻撃のコマ）。
 * ChatGPT（画像生成）で作って整えたもの。このプロジェクトに入れて、主人公の見た目にもできる。
 */
export default function HeroSamplesSection({ store, content }: { store: ProjectStore; content: GameContent }) {
  const [manifest, setManifest] = useState<HeroManifest | null>(null);
  const [error, setError] = useState("");
  const [row, setRow] = useState(0);
  const [busy, setBusy] = useState("");
  const [asPlayer, setAsPlayer] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    if (bundled) { setManifest(bundled.heroes.manifest as HeroManifest); return; } // ファイル版: 工房の中に入っている
    fetch(`${base()}heroes.json`).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(setManifest, e => setError(`見本を読み込めません（${e instanceof Error ? e.message : String(e)}）`)); }, []);

  const add = async (s: HeroSet) => {
    if (!prepareForAiPictures(store, content)) return;
    setBusy(s.id);
    try {
      const tool = manifest!.provenance.source;
      const note = `画風の見本「${s.label}」（${manifest!.provenance.tool}）`;
      for (const [type, file, id] of [["walk", s.walk, `hero-${s.id}`], ["portrait", s.face, `face-hero-${s.id}`], ["attack", s.attack, `atk-hero-${s.id}`]] as const) {
        const res = await fetch(heroUrl(file));
        if (!res.ok) throw new Error(`${file} を読み込めません`);
        await registerAiPicture(store, content, { assetId: id, type, blob: await res.blob(), tool, note, confirmed });
      }
      if (asPlayer) store.updateJson<Record<string, unknown>>("project.json", p => { p.player = { ...((p.player as Record<string, unknown> | undefined) ?? {}), sprite: `hero-${s.id}` }; });
      store.log("ok", `画風の見本「${s.label}」を入れました（hero-${s.id}・face-hero-${s.id}・atk-hero-${s.id}）${asPlayer ? "。主人公の見た目にしました" : ""}${confirmed ? "。売るゲームに使えると記録しました" : "。売るゲームに使う前に、生成サービスの規約を読んで「絵と音」の「このゲームの素材」の「規約を読んだ: 売ってよい」を押してください"}`);
    } catch (e) { store.log("error", `入れられません: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(""); }
  };

  if (error) return <section className="maker-section"><p className="error-text small">{error}</p></section>;
  if (!manifest) return <section className="maker-section"><p className="muted small">読み込み中…</p></section>;
  return <section className="maker-section hero-samples">
    <p className="muted small">同じオリジナルの主人公（剣士）を、画風ごとに描いた見本です。歩く絵（4方向×4コマ）・顔グラフィック（表情5つ）・攻撃のコマ（4方向×4コマ）が1組です。作品の雰囲気に合う画風を選ぶ目安にも使えます。</p>
    <p className="small text-amber">ChatGPT（画像生成）で作った絵です。売るゲームに使えるかは、生成サービス（OpenAI）の利用規約で決まります。規約を読んで確かめたら、下の「確かめた」に印を付けて入れるか、入れたあとで「絵と音」の「このゲームの素材」の「規約を読んだ: 売ってよい」を押してください（それまで販売前チェックは「要確認」）。素材パックとして配ることはできません。</p>
    <div className="row">
      <label>向き <select value={row} onChange={e => setRow(Number(e.target.value))}>{["下", "左", "右", "上"].map((l, i) => <option key={l} value={i}>{l}向き</option>)}</select></label>
      <label><input type="checkbox" checked={asPlayer} onChange={e => setAsPlayer(e.target.checked)} />入れたら主人公の見た目にする</label>
      <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />生成サービスの規約を読み、売るゲームに使えると確かめた</label>
    </div>
    <div className="hero-grid">{manifest.sets.map(s => <article key={s.id} className="hero-card">
      <header><b>{s.label}</b></header>
      <div className="hero-previews">
        <SheetPreview src={heroUrl(s.walk)} row={row} ms={180} />
        <SheetPreview src={heroUrl(s.attack)} row={row} ms={140} />
      </div>
      <img className="hero-faces" src={heroUrl(s.face)} alt={`${s.label}の顔グラフィック（普通・笑顔・怒り・悲しみ・驚き）`} />
      <ul className="small">
        <li>特徴: {s.feature}</li>
        <li>雰囲気: {s.mood}</li>
        <li>向いている作品: {s.suits}</li>
      </ul>
      <button className="button primary" disabled={Boolean(busy)} onClick={() => void add(s)}><Plus size={13} /> {busy === s.id ? "入れています…" : "このプロジェクトに入れる"}</button>
    </article>)}</div>
  </section>;
}
