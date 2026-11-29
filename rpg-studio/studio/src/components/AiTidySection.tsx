import { useEffect, useRef, useState } from "react";
import { ClipboardCopy, Upload } from "lucide-react";
import type { GameContent } from "@rpg/schema";
import { TIDY_LAYOUT, tidySheet, type Rgba, type TidyKind } from "../../../packages/cli/src/artgen/tidy";
import { prepareForAiPictures, registerAiPicture } from "../lib/registerGenerated";
import { rgbaToPngBlob } from "../lib/renderInBrowser";
import { AI_ART_STYLES, aiArtPrompts, DEFAULT_CHARACTER } from "../lib/aiArtPrompts";
import type { ProjectStore } from "../lib/useProject";

async function fileToRgba(file: File): Promise<Rgba> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  const g = canvas.getContext("2d")!;
  g.drawImage(bitmap, 0, 0);
  return { width: bitmap.width, height: bitmap.height, data: g.getImageData(0, 0, bitmap.width, bitmap.height).data };
}

/**
 * AIで作った絵を整えて取り込む: ChatGPT などで作った大きなスプライトシート・顔グラフィックを、
 * 工房の形（64×64 の4×4、96×96 の5×1）にそろえて（背景を消す・マスに合わせて縮める・足元をそろえる・色数を減らす）登録する。
 * CLI: pnpm rpg art tidy
 */
export default function AiTidySection({ store, content }: { store: ProjectStore; content: GameContent }) {
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<TidyKind>("walk");
  const [result, setResult] = useState<{ image: Rgba; notes: string[] } | null>(null);
  const [id, setId] = useState("");
  const [tool, setTool] = useState("ChatGPT（画像生成）");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [style, setStyle] = useState<string>(AI_ART_STYLES[0].id);
  const [character, setCharacter] = useState(DEFAULT_CHARACTER);
  const [copied, setCopied] = useState("");
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(c => (c === key ? "" : c)), 1500); }
    catch { window.prompt("コピーできませんでした。下の文を選んでコピーしてください", text); }
  };

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    void (async () => {
      try { const r = tidySheet(await fileToRgba(file), kind); if (!cancelled) setResult(r); }
      catch (e) { if (!cancelled) { setResult(null); store.log("error", `整えられません: ${e instanceof Error ? e.message : String(e)}`); } }
    })();
    return () => { cancelled = true; };
  }, [file, kind, store]);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !result) return;
    c.width = result.image.width * 2; c.height = result.image.height * 2;
    const tmp = document.createElement("canvas"); tmp.width = result.image.width; tmp.height = result.image.height;
    tmp.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(result.image.data), result.image.width, result.image.height), 0, 0);
    const g = c.getContext("2d")!; g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height); g.drawImage(tmp, 0, 0, c.width, c.height);
  }, [result]);

  const prefix = kind === "walk" ? "chr-" : kind === "attack" ? "atk-" : "face-";
  const choose = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    if (!id) setId(f.name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "ai-art");
  };
  const add = async () => {
    if (!result) return;
    const assetId = `${prefix}${id}`;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) { window.alert("ID は英小文字・数字・ハイフンで入れてください"); return; }
    if (content.assets.assets.some(a => a.id === assetId) && !window.confirm(`${assetId} はもうあります。置き換えますか？`)) return;
    if (!prepareForAiPictures(store, content)) return;
    setBusy(true);
    try {
      const blob = await rgbaToPngBlob(result.image);
      await registerAiPicture(store, content, { assetId, type: kind, blob, tool: tool.trim() || "AI画像生成", note: `AIで作った絵を整えて取り込み（元: ${file?.name ?? "?"}）。${result.notes.join("。")}`, confirmed });
      store.log("ok", `${assetId} を登録しました${confirmed ? "（売るゲームに使えると記録）" : `。売るゲームに使う前に、${tool} の規約を読んで「絵と音」の「このゲームの素材」の「規約を読んだ: 売ってよい」を押してください`}`);
    } catch (e) { store.log("error", `取り込めません: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  };

  return <section className="maker-section ai-tidy">
    <p className="muted small">ChatGPT などで作った大きなスプライトシートや顔グラフィックを、工房で使える形にそろえて取り込みます。背景を消し、マスに合わせて縮め、足元の高さをそろえ、色数を128色以内にまとめます。作り方のプロンプトは、下の「ChatGPTに頼む文」か docs/ai-art-prompts.md にあります。CLI: <code>pnpm rpg art tidy</code></p>
    <details className="ai-prompts">
      <summary>ChatGPTに頼む文（コピーして使う）</summary>
      <p className="muted small">①で設定画を作ってから、同じ会話の中で②③④を頼むと、コマごとに顔が変わりにくくなります。マスがずれても、ここで取り込むときに整えます。うまくいかないときは「下向きの4コマだけ」のように1行ずつ頼んでください。</p>
      <div className="row">
        <label>画風 <select value={style} onChange={e => setStyle(e.target.value)}>{AI_ART_STYLES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <label className="grow">どんなキャラ？ <input value={character} onChange={e => setCharacter(e.target.value)} style={{ width: "100%" }} /></label>
      </div>
      {aiArtPrompts(AI_ART_STYLES.find(s => s.id === style)!.text, character.trim() || DEFAULT_CHARACTER).map(p => <div key={p.id} className="ai-prompt">
        <div className="row"><b className="small">{p.label}</b><button className="button tiny" onClick={() => void copy(p.id, p.text)}><ClipboardCopy size={11} /> {copied === p.id ? "コピーしました" : "コピー"}</button></div>
        <pre className="small">{p.text}</pre>
      </div>)}
      <p className="muted small">既存の作品・作家・ゲームのキャラクターや絵柄に似せる頼み方はしないでください（作品名やキャラクター名を入れない）。</p>
    </details>
    <input ref={input} type="file" accept="image/png,image/webp,image/jpeg" hidden onChange={e => { choose(e.target.files?.[0]); e.target.value = ""; }} />
    <div className="row">
      <label>何の絵？ <select value={kind} onChange={e => setKind(e.target.value as TidyKind)}>{(Object.keys(TIDY_LAYOUT) as TidyKind[]).map(k => <option key={k} value={k}>{TIDY_LAYOUT[k].label}</option>)}</select></label>
      <button className="button" onClick={() => input.current?.click()}><Upload size={13} /> {file ? `選び直す（${file.name}）` : "画像を選ぶ"}</button>
    </div>
    {result && <>
      <canvas ref={canvas} className="ai-tidy-preview" />
      <p className="muted small">{result.notes.join("・")}</p>
      <div className="row">
        <label>ID <span className="muted small">{prefix}</span><input value={id} onChange={e => setId(e.target.value.toLowerCase())} style={{ width: "12em" }} /></label>
        <label>作ったサービス <input value={tool} onChange={e => setTool(e.target.value)} style={{ width: "14em" }} /></label>
        <button className="button primary" disabled={busy} onClick={() => void add()}>{busy ? "取り込み中…" : "このプロジェクトに入れる"}</button>
      </div>
      <label className="small"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />使ったサービスの規約を読み、売るゲームに使えると確かめた</label>
      <p className="small text-amber">AIで作った絵は、売るゲームに使えるかがサービス（とプラン）の規約で決まります。あとで確かめた場合は「絵と音」の「このゲームの素材」の「規約を読んだ: 売ってよい」を押してください。</p>
    </>}
  </section>;
}
