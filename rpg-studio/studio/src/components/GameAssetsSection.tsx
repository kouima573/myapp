import { useMemo, useState } from "react";
import { AlertTriangle, ChevronRight, Play, Square, Trash2, Volume2 } from "lucide-react";
import { assetUsage, type AssetEntry, type AssetNav, type AssetRights, type GameContent } from "@rpg/schema";
import type { ImageMap } from "../../../packages/runtime/src/render";
import type { ProjectStore } from "../lib/useProject";

/** Kinds grouped the way people think about them. */
const GROUPS: Array<{ id: string; label: string; kinds: AssetEntry["kind"][] }> = [
  { id: "people", label: "人物・敵の絵", kinds: ["character", "enemy", "animation"] },
  { id: "faces", label: "顔", kinds: ["portrait"] },
  { id: "tiles", label: "タイル", kinds: ["tileset"] },
  { id: "pictures", label: "背景・一枚絵", kinds: ["background"] },
  { id: "music", label: "曲", kinds: ["song", "bgm"] },
  { id: "sounds", label: "効果音", kinds: ["sfx"] },
  { id: "fonts", label: "フォント", kinds: ["font"] },
];
const KIND_WORD: Record<AssetEntry["kind"], string> = { tileset: "タイル", character: "キャラ", enemy: "敵", animation: "アニメ", portrait: "顔", background: "背景", bgm: "BGM", sfx: "効果音", song: "楽譜の曲", font: "フォント" };
const AUDIO = new Set<AssetEntry["kind"]>(["bgm", "sfx", "song"]);

/** Where the asset came from, in plain words. */
function originWords(a: AssetEntry): string {
  if (a.origin === "original") return "自作";
  if (a.origin === "generated") {
    if (a.sourceId?.startsWith("builtin")) return "工房で作成";
    if (a.sourceId?.startsWith("ai")) return `AIで作成${a.generator?.tool ? `（${String(a.generator.tool)}）` : ""}`;
    return "生成";
  }
  if (a.origin === "site") return `素材サイト${a.source ? `（${a.source}）` : ""}`;
  if (a.origin === "purchased") return "購入";
  return "依頼";
}

interface Props {
  store: ProjectStore; content: GameContent; images: ImageMap;
  rights: Map<string, AssetRights>; warnings: (a: AssetEntry) => string[];
  recordCommercial: (a: AssetEntry, value: boolean | undefined) => void;
  recordCommercialMany: (list: AssetEntry[], where: string) => void;
  preview: (a: AssetEntry) => void; playing: string | null;
  onGo?: (nav: AssetNav) => void;
}

/**
 * このゲームの素材: 使っている絵・曲・効果音・フォントを種類ごとに並べ、それぞれ「どこで使っているか」（押すとその場所を開く）、
 * 使っていない素材、売る前に確認が要る素材を一目で分かるようにする。
 */
export default function GameAssetsSection({ store, content, images, rights, warnings, recordCommercial, recordCommercialMany, preview, playing, onGo }: Props) {
  const assets = content.assets.assets;
  const usage = useMemo(() => assetUsage(store.texts, assets), [store.texts, assets]);
  const isSample = (a: AssetEntry) => Boolean((store.source as { isSampleAsset?: (x: AssetEntry) => boolean }).isSampleAsset?.(a));
  const [group, setGroup] = useState<string>("all");
  const [only, setOnly] = useState<"" | "unused" | "check" | "sample">("");
  const [open, setOpen] = useState<string | null>(null);

  const counts = {
    unused: usage.unused.length,
    check: assets.filter(a => rights.get(a.id)?.sell === "check" || warnings(a).length).length,
    sample: assets.filter(isSample).length,
    unusedBytes: assets.filter(a => usage.unused.includes(a.id)).reduce((s, a) => s + a.bytes, 0),
  };
  const shown = assets.filter(a => (group === "all" || GROUPS.find(g => g.id === group)?.kinds.includes(a.kind))
    && (only === "" || (only === "unused" ? usage.unused.includes(a.id) : only === "check" ? rights.get(a.id)?.sell === "check" || warnings(a).length > 0 : isSample(a))));
  // Used ones first, then by kind group
  const order = (a: AssetEntry) => (usage.unused.includes(a.id) ? 100 : 0) + GROUPS.findIndex(g => g.kinds.includes(a.kind));
  shown.sort((a, b) => order(a) - order(b));

  const remove = (a: AssetEntry) => {
    if (!window.confirm(`「${a.id}」を素材の一覧から外しますか？\nゲームのどこからも使っていない素材です。外すと、書き出すゲームに入らなくなり、そのぶん軽くなります（ファイル自体はプロジェクトに残ります）。`)) return;
    store.updateJson<{ assets: Array<{ id: string }> }>(content.project.assetsPath, d => { d.assets = d.assets.filter(x => x.id !== a.id); });
    store.log("ok", `${a.id} を素材の一覧から外しました（${(a.bytes / 1024).toFixed(0)}KB 軽くなります）`);
  };

  const thumb = (a: AssetEntry) => {
    const img = images[a.id];
    if (AUDIO.has(a.kind)) return <button className="asset-card-play" onClick={() => preview(a)} title={playing === a.id ? "止める" : "試聴"} aria-label={`${a.id} を試聴`}>
      {playing === a.id ? <Square size={18} /> : a.kind === "sfx" ? <Volume2 size={18} /> : <Play size={18} />}</button>;
    if (!img?.src) return <span className="asset-card-noimg">{KIND_WORD[a.kind]}</span>;
    const cols = a.columns ?? 1, rows = a.rows ?? 1;
    // sheets: show the first frame (characters, faces); tiles and pictures: the whole image
    const frame = (a.kind === "character" || a.kind === "enemy" || a.kind === "portrait" || a.kind === "animation") && (cols > 1 || rows > 1);
    return <span className={`asset-card-img ${frame ? "frame" : ""}`} style={frame ? { backgroundImage: `url(${img.src})`, backgroundSize: `${cols * 100}% ${rows * 100}%` } : { backgroundImage: `url(${img.src})` }} role="img" aria-label={a.id} />;
  };

  return <section className="card wide game-assets">
    <header><h3>このゲームの素材</h3><span className="muted small">{assets.length}点・{(assets.reduce((s, a) => s + a.bytes, 0) / 1024 / 1024).toFixed(2)}MB</span></header>
    <p className="muted small">このゲームで使っている絵・曲・効果音・フォントです。「使っている所」を押すと、その場所を開きます。</p>
    <div className="chips game-assets-filter" role="tablist" aria-label="種類">
      <button role="tab" aria-selected={group === "all"} className={`chip ${group === "all" ? "is-on" : ""}`} onClick={() => setGroup("all")}>すべて {assets.length}</button>
      {GROUPS.map(g => { const n = assets.filter(a => g.kinds.includes(a.kind)).length; return n ? <button key={g.id} role="tab" aria-selected={group === g.id} className={`chip ${group === g.id ? "is-on" : ""}`} onClick={() => setGroup(g.id)}>{g.label} {n}</button> : null; })}
    </div>
    <div className="chips game-assets-filter" aria-label="しぼりこみ">
      {counts.unused > 0 && <button className={`chip warn ${only === "unused" ? "is-on" : ""}`} aria-pressed={only === "unused"} onClick={() => setOnly(only === "unused" ? "" : "unused")}>使っていない {counts.unused}（{(counts.unusedBytes / 1024).toFixed(0)}KB）</button>}
      {counts.check > 0 && <button className={`chip warn ${only === "check" ? "is-on" : ""}`} aria-pressed={only === "check"} onClick={() => setOnly(only === "check" ? "" : "check")}>売る前に確認が要る {counts.check}</button>}
      {counts.sample > 0 && <button className={`chip ${only === "sample" ? "is-on" : ""}`} aria-pressed={only === "sample"} onClick={() => setOnly(only === "sample" ? "" : "sample")}>見本から借りている {counts.sample}</button>}
      {!counts.unused && !counts.check && <span className="muted small">すべての素材が使われていて、権利の確認も済んでいます。</span>}
    </div>
    {only === "check" && (() => {
      // one decision per service / site: the terms are the same for all of its files
      const bySource = new Map<string, AssetEntry[]>();
      // group by the service really used (the generator tool), not the catalog's broad category (AI画像生成 covers many services)
      const keyOf = (a: AssetEntry) => (a.origin === "generated" && a.generator?.tool ? String(a.generator.tool) : a.source || originWords(a));
      for (const a of shown) if (rights.get(a.id)?.sell === "check") { const k = keyOf(a); bySource.set(k, [...(bySource.get(k) ?? []), a]); }
      return bySource.size > 0 && <div className="asset-bulk">
        <p className="muted small">規約は出どころ（サービス・サイト）ごとに読みます。読んで確かめたら、出どころごとにまとめて記録できます。</p>
        {[...bySource].map(([src, list]) => <div key={src} className="row"><b className="small">{src}</b><span className="muted small">{list.length}点</span><button className="button tiny" onClick={() => recordCommercialMany(list, src)}>規約を読んだ: まとめて売ってよい</button></div>)}
      </div>;
    })()}
    {shown.length === 0 ? <p className="muted small">当てはまる素材はありません。</p> : <ul className="asset-cards">{shown.map(a => {
      const uses = usage.uses.get(a.id) ?? [];
      const r = rights.get(a.id);
      const warn = warnings(a);
      const unused = uses.length === 0;
      const expanded = open === a.id;
      return <li key={a.id} className={`asset-card ${unused ? "is-unused" : ""}`}>
        <div className="asset-card-thumb">{thumb(a)}</div>
        <div className="asset-card-body">
          <div className="asset-card-title"><b className="mono">{a.id}</b> <span className="tag">{KIND_WORD[a.kind]}</span>{isSample(a) && <span className="badge warn" title="見本のゲームから借りている素材です">見本</span>}</div>
          <div className="muted small">{originWords(a)}・{(a.bytes / 1024).toFixed(1)}KB</div>
          {unused
            ? <div className="asset-card-uses small"><span className="badge warn">使っていない</span> <button className="link-button" onClick={() => remove(a)}><Trash2 size={11} /> 一覧から外す</button></div>
            : <ul className="asset-card-uses small">
              {(expanded ? uses : uses.slice(0, 2)).map(u => <li key={u.label}>{onGo ? <button className="link-button" onClick={() => onGo(u.nav)}><ChevronRight size={11} /> {u.label}</button> : u.label}</li>)}
              {uses.length > 2 && <li><button className="link-button muted" onClick={() => setOpen(expanded ? null : a.id)}>{expanded ? "たたむ" : `ほか ${uses.length - 2} か所`}</button></li>}
            </ul>}
          {(warn.length > 0 || r?.sell === "check" || a.commercial !== undefined) && <div className="asset-card-rights small">
            {warn.map(w => <span key={w} className="badge error"><AlertTriangle size={11} /> {w}</span>)}
            {r?.sell === "check" && <><span className="badge warn" title={r.sellReason}>売る前に要確認</span>
              <button className="button tiny" onClick={() => recordCommercial(a, true)}>規約を読んだ: 売ってよい</button>
              <button className="button tiny" onClick={() => recordCommercial(a, false)}>売れない</button></>}
            {a.commercial !== undefined && <><span className={a.commercial ? "badge ok" : "badge error"}>{a.commercial ? "商用可と記録" : "商用不可と記録"}</span><button className="button tiny" onClick={() => recordCommercial(a, undefined)}>取り消す</button></>}
          </div>}
          <details className="asset-card-more small"><summary>出どころ・ライセンス</summary>
            <div>{a.source}・{a.license}{a.author ? `・作者 ${a.author}` : ""}{a.termsCheckedAt ? `・規約確認 ${a.termsCheckedAt}` : ""}{a.credit ? `・表記「${a.credit}」` : ""}{!a.redistributable ? "・再配布不可" : ""}</div>
            {a.notes && <div className="muted">メモ: {a.notes}</div>}
            <div className="muted mono">{a.path}</div>
          </details>
        </div>
      </li>;
    })}</ul>}
  </section>;
}
