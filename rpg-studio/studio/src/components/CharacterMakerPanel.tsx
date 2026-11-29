import { useEffect, useMemo, useRef, useState } from "react";
import { Dices, Download, Plus } from "lucide-react";
import type { AssetEntry, GameContent } from "@rpg/schema";
import {
  BODY_TYPES, CHARACTERS, drawCharacterFrame, EARS, FACINGS, HAIR_STYLES, HEADGEARS, ITEMS, LOOK_LABELS, OUTFITS, PART_LABELS, randomCharacter, renderCharacterSheet, SPECIALS,
  type CharacterSpec, type Look,
} from "../../../packages/cli/src/artgen/characters";
import { download } from "../lib/browserExport";
import { EXPRESSIONS, EXPRESSION_LABELS, renderPortraitSheet } from "../../../packages/cli/src/artgen/portraits";
import { drawImg, registerGenerated } from "../lib/registerGenerated";
import { rgbaToPngBlob } from "../lib/renderInBrowser";
import type { ProjectStore } from "../lib/useProject";
import { autoId, isIdText } from "../lib/autoId";

const label = (v: string) => PART_LABELS[v] ?? v;
const clone = (s: CharacterSpec): CharacterSpec => JSON.parse(JSON.stringify(s)) as CharacterSpec;

/**
 * キャラクター作り: 体型・肌・髪・服・帽子・耳・しっぽ・持ち物を選んで、歩くキャラクター（4方向×4コマ）を作る。
 * 内蔵ジェネレーター製（MIT）として登録されるので、ゲームに使うのも素材パックとして配る・売るのも自由。CLI: pnpm rpg art character
 */
export default function CharacterMakerPanel({ store, content }: { store: ProjectStore; content: GameContent }) {
  const [spec, setSpec] = useState<CharacterSpec>(() => clone(CHARACTERS[0]!));
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const seed = useRef(1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const faceCanvas = useRef<HTMLCanvasElement>(null);
  const [withFace, setWithFace] = useState(true);
  const faces = useMemo(() => renderPortraitSheet(spec), [spec]);
  useEffect(() => { const c = faceCanvas.current; if (!c) return; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); drawImg(c, faces); }, [faces]);
  const made = useMemo(() => content.assets.assets.filter(a => a.kind === "character" && typeof a.generator?.spec === "string"), [content]);

  // Walking preview: the 4 directions side by side, 4x.
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const c = canvas.current; if (!c) return;
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, c.width, c.height);
      FACINGS.forEach((facing, i) => {
        const img = drawCharacterFrame(spec, facing, frame);
        const tmp = document.createElement("canvas"); tmp.width = img.w; tmp.height = img.h;
        tmp.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.w, img.h), 0, 0);
        ctx.drawImage(tmp, i * 128, 0, 128, 128);
      });
      frame = (frame + 1) % 4;
    };
    draw();
    const timer = window.setInterval(draw, 180);
    return () => window.clearInterval(timer);
  }, [spec]);

  const set = (recipe: (s: CharacterSpec) => void) => setSpec(current => { const next = clone(current); recipe(next); return next; });
  const autoValue = autoId(name, "chara", x => content.assets.assets.some(a => a.id === `chr-${x}`));
  /** 名前から自動で作るID（自分で入れたときはそちら） */
  const useId = id || autoValue;
  const assetId = `chr-${useId}`;
  const exists = content.assets.assets.some(a => a.id === assetId);

  const pngBlob = () => { const sheet = renderCharacterSheet(spec); return rgbaToPngBlob({ width: sheet.w, height: sheet.h, data: sheet.data }); };
  const addToProject = async () => {
    if (!name.trim()) { window.alert("名前を入れてください"); return; }
    if (id && !isIdText(id)) { window.alert("ID は英小文字・数字・ハイフンで入れてください（空なら名前から自動で決めます）"); return; }
    if (exists && !window.confirm(`${assetId} はもうあります。作り直した絵で置き換えますか？`)) return;
    if (!store.source.saveImage) { window.alert("この環境では画像を保存できません"); return; }
    setBusy(true);
    try {
      const path = `assets/characters/${assetId}.png`;
      const blob = await pngBlob();
      const expected = exists && store.source.assetHash ? await store.source.assetHash(path) : "";
      const saved = await store.source.saveImage(path, blob, expected);
      if (!saved.ok) throw new Error(saved.error);
      const full = { ...spec, id: useId, name: name.trim(), tags: [...new Set([...(spec.tags ?? []), "custom"])] };
      const entry: AssetEntry = {
        id: assetId, path, kind: "character", mimeType: "image/png", bytes: saved.bytes, source: "RPGシステム工房の内蔵ジェネレーター",
        license: "MIT（RPGシステム工房の内蔵ジェネレーター。オリジナル生成物）", origin: "generated", sourceId: "builtin-art", creditRequired: false, redistributable: true,
        notes: `キャラクター作りで作成（${name.trim()}）。`, generator: { tool: "キャラクター作り", spec: JSON.stringify(full) },
        tileWidth: 64, tileHeight: 64, columns: 4, rows: 4, frameDurationMs: 160, frameOrder: [0, 1, 2, 3], loop: true,
      };
      store.updateJson<{ assets: AssetEntry[] }>(content.project.assetsPath, data => { data.assets = [...data.assets.filter(a => a.id !== assetId), entry]; });
      if (withFace) {
        await registerGenerated(store, content, { assetId: `face-${useId}`, path: `assets/portraits/face-${useId}.png`, kind: "portrait", img: faces, note: `顔グラフィック作りで作成（${name.trim()}。face 0=普通 1=笑顔 2=怒り 3=悲しみ 4=驚き）。`,
          generator: { tool: "顔グラフィック作り", spec: JSON.stringify(full) }, grid: { tileWidth: 96, tileHeight: 96, columns: 5, rows: 1 } });
      }
      store.log("ok", `${assetId}（${name.trim()}）${withFace ? `と顔グラフィック face-${useId}` : ""}を登録しました。人物の見た目（sprite）や会話の顔（portrait）に選べます。素材パックにも入れられます`);
    } catch (error) { store.log("error", `キャラクターを保存できません: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setBusy(false); }
  };

  const select = <T extends string,>(value: T | undefined, options: readonly T[], onChange: (v: T | undefined) => void, none?: string) =>
    <select value={value ?? ""} onChange={e => onChange((e.target.value || undefined) as T | undefined)}>
      {none && <option value="">{none}</option>}
      {options.map(o => <option key={o} value={o}>{label(o)}</option>)}
    </select>;
  const color = (value: string | undefined, onChange: (v: string) => void, fallback = "#808080") => <input type="color" value={value ?? fallback} onChange={e => onChange(e.target.value)} />;

  return <section className="maker-section character-maker">
    <p className="muted small">部品を選んで、歩くキャラクター（4方向×4コマ）を作ります。CLI: <code>pnpm rpg art character</code></p>
    <div className="row">
      <label>見本から <select value="" onChange={e => { const t = CHARACTERS.find(c => c.id === e.target.value); if (t) setSpec(clone(t)); }}><option value="">選ぶ…</option>{CHARACTERS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      {made.length > 0 && <label>作ったものを開く <select value="" onChange={e => { const a = made.find(x => x.id === e.target.value); if (a) { const s = JSON.parse(String(a.generator!.spec)) as CharacterSpec; setSpec(s); setName(s.name); setId(a.id.replace(/^chr-/, "")); } }}><option value="">選ぶ…</option>{made.map(a => <option key={a.id} value={a.id}>{a.id}</option>)}</select></label>}
      <button className="button" onClick={() => setSpec(randomCharacter(`${Date.now()}-${seed.current++}`))}><Dices size={13} /> おまかせ</button>
    </div>
    <canvas ref={canvas} className="character-preview" width={512} height={128} aria-label="歩くキャラクターの見本（下・左・右・上）" />
    <div className="face-preview"><canvas ref={faceCanvas} width={480} height={96} aria-label="顔グラフィック（表情5つ）" /><div className="face-labels">{EXPRESSIONS.map((e, i) => <span key={e}>{i}: {EXPRESSION_LABELS[e]}</span>)}</div></div>
    <div className="character-parts">
      <label>画風<select value={spec.look ?? "classic"} onChange={e => set(s => { s.look = e.target.value === "legacy" ? "legacy" : undefined; })}>{(["classic", "legacy"] as Look[]).map(l => <option key={l} value={l}>{l === "classic" ? "すっきり（標準）" : LOOK_LABELS[l]}</option>)}</select></label>
      <label>体型{select(spec.body ?? "adult", BODY_TYPES, v => set(s => { s.body = v; }))}</label>
      <label>肌{color(spec.skin, v => set(s => { s.skin = v; }), "#f2d0b0")}</label>
      <label>髪型{select(spec.hair?.style, HAIR_STYLES, v => set(s => { s.hair = v ? { style: v, color: s.hair?.color ?? "#7a4a2a" } : undefined; }), "なし（帽子など）")}{spec.hair && color(spec.hair.color, v => set(s => { s.hair!.color = v; }))}</label>
      <label>服{select(spec.outfit.type, OUTFITS, v => set(s => { if (v) s.outfit.type = v; }))}{color(spec.outfit.main, v => set(s => { s.outfit.main = v; }))}{color(spec.outfit.accent, v => set(s => { s.outfit.accent = v; }), "#6a4a2a")}</label>
      <label>ズボン・くつ{color(spec.outfit.pants, v => set(s => { s.outfit.pants = v; }), "#4a4038")}{color(spec.outfit.shoes, v => set(s => { s.outfit.shoes = v; }), "#3a2a24")}</label>
      <label>かぶり物{select(spec.headgear?.type, HEADGEARS, v => set(s => { s.headgear = v ? { type: v, color: s.headgear?.color ?? "#6a4a2a", accent: s.headgear?.accent } : undefined; }), "なし")}{spec.headgear && color(spec.headgear.color, v => set(s => { s.headgear!.color = v; }))}</label>
      <label>持ち物{select(spec.item, ITEMS, v => set(s => { s.item = v; }), "なし")}</label>
      <label>耳{select(spec.ears, EARS, v => set(s => { s.ears = v; if (v && !s.earColor) s.earColor = s.hair?.color ?? "#7a4a2a"; }), "ふつう")}{spec.ears && color(spec.earColor, v => set(s => { s.earColor = v; }))}</label>
      <label><input type="checkbox" checked={Boolean(spec.tail)} onChange={e => set(s => { s.tail = e.target.checked ? s.hair?.color ?? "#7a4a2a" : undefined; })} />しっぽ{spec.tail && color(spec.tail, v => set(s => { s.tail = v; }))}</label>
      <label><input type="checkbox" checked={Boolean(spec.cape)} onChange={e => set(s => { s.cape = e.target.checked ? "#b84a3a" : undefined; })} />マント{spec.cape && color(spec.cape, v => set(s => { s.cape = v; }))}</label>
      <label><input type="checkbox" checked={Boolean(spec.beard)} onChange={e => set(s => { s.beard = e.target.checked ? s.hair?.color ?? "#9a98a0" : undefined; })} />ひげ{spec.beard && color(spec.beard, v => set(s => { s.beard = v; }))}</label>
      <label>特別{select(spec.special, SPECIALS, v => set(s => { s.special = v; }), "なし")}</label>
    </div>
    <div className="row">
      <label>名前<input value={name} onChange={e => setName(e.target.value)} placeholder="例: 狐の娘" /></label>
      <details className="id-details"><summary>ID: <code>chr-{useId}</code>{id ? "" : "（名前から自動）"}</summary><label>自分で決める（英小文字・数字・ハイフン）<input value={id} onChange={e => setId(e.target.value.toLowerCase())} placeholder={autoValue} /></label></details>
      <label><input type="checkbox" checked={withFace} onChange={e => setWithFace(e.target.checked)} />顔グラフィックも作る</label>
      <button className="button primary" disabled={busy} onClick={() => void addToProject()}><Plus size={13} /> {exists ? "置き換える" : "このプロジェクトに追加"}</button>
      <button className="button" onClick={() => void pngBlob().then(async b => download(`${useId || "character"}.png`, new Uint8Array(await b.arrayBuffer()), "image/png"))}><Download size={13} /> PNGで保存</button>
    </div>
    <p className="muted small">追加すると <code>assets/characters/chr-ID.png</code>（64×64のコマが4列×4行。行は 下・左・右・上）として登録されます。人物や主人公の見た目に選べ、「絵と音」の「このゲームの素材」の素材パックにも入れられます。</p>
  </section>;
}
