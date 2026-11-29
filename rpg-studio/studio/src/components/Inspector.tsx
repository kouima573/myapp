import { useEffect, useState, type ReactNode } from "react";
import { Play, Trash2 } from "lucide-react";
import { EntitySchema, RegionSchema, NpcSchema, type Entity, type GameContent, type GameMap, type Interactable, type Npc, type Portal } from "@rpg/schema";
import type { z } from "zod";
import type { ProjectStore } from "../lib/useProject";
import type { Selection } from "./MapEditor";
import EntityForm from "./EntityForm";
import { ScriptField } from "./ScriptsPanel";
import UsagePanel from "./UsagePanel";
import { ConditionEditor, EffectListEditor, LightWeatherEditor, TintEditor } from "./forms";
import AskAiBox from "./AskAiBox";

interface Props {
  store: ProjectStore;
  content: GameContent;
  mapId: string;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onPlayFrom: (x: number, y: number) => void;
  onOpenFile: (file: string) => void;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

/** Text input that commits on blur / Enter, so typing does not save a half-written value. */
export function TextInput({ value, onCommit, mono, type = "text", min, max }: { value: string | number; onCommit: (value: string) => void; mono?: boolean; type?: string; min?: number; max?: number }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => { if (draft !== String(value)) onCommit(draft); };
  return <input className={mono ? "mono" : undefined} type={type} min={min} max={max} value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setDraft(String(value)); }} />;
}

/** JSON editor for nested data (conditions, dialogue rules). Only valid values are committed. */
export function JsonField<T>({ value, schema, onCommit, placeholder, rows = 3 }: { value: T | undefined; schema: z.ZodType<T>; onCommit: (value: T | undefined) => void; placeholder?: string; rows?: number }) {
  const text = value === undefined ? "" : rows > 6 ? JSON.stringify(value, null, 2) : JSON.stringify(value);
  const [draft, setDraft] = useState(text);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setDraft(text); setError(null); }, [text]);
  const commit = () => {
    if (draft.trim() === "") { setError(null); if (value !== undefined) onCommit(undefined); return; }
    let parsed: unknown;
    try { parsed = JSON.parse(draft); } catch { setError("JSONとして読めません"); return; }
    const result = schema.safeParse(parsed);
    if (!result.success) { setError(result.error.issues[0]?.message ?? "形式が違います"); return; }
    setError(null);
    if (JSON.stringify(result.data) !== text) onCommit(result.data);
  };
  return <>
    <textarea className={`mono ${error ? "has-error" : ""}`} rows={rows} value={draft} placeholder={placeholder} onChange={e => setDraft(e.target.value)} onBlur={commit} spellCheck={false} />
    {error && <span className="field-error">{error}</span>}
  </>;
}

const DirectionSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) =>
  <select value={value} onChange={e => onChange(e.target.value)}>
    <option value="down">下</option><option value="up">上</option><option value="left">左</option><option value="right">右</option>
  </select>;

export default function Inspector({ store, content, mapId, selection, onSelect, onPlayFrom, onOpenFile }: Props) {
  const map = content.maps[mapId]!;
  const mapPath = content.project.maps.find(m => m.id === mapId)!.path;
  const characters = content.assets.assets.filter(a => a.kind === "character");
  const edit = (recipe: (draft: GameMap) => void) => store.updateJson<GameMap>(mapPath, recipe);

  if (!selection) {
    return <div className="inspector">
      <AskAiBox key={mapId} store={store} focus="map" mapId={mapId} onTaken={things => {
        const hit = things.find(t => t.map === mapId && ["npc", "interactable", "portal", "entity", "region"].includes(t.kind));
        const v = hit?.value as { x?: number; y?: number } | undefined;
        if (hit && typeof v?.x === "number" && typeof v?.y === "number") onSelect({ kind: hit.kind as "npc", id: hit.id, x: v.x, y: v.y });
      }} />
      <h3>マップ設定</h3>
      <Field label="タイトル"><TextInput value={map.title} onCommit={v => { edit(d => { d.title = v || d.title; }); store.updateJson<{ maps: Array<{ id: string; title: string }> }>("project.json", d => { const ref = d.maps.find(m => m.id === mapId); if (ref) ref.title = v || ref.title; }); }} /></Field>
      <div className="field-row">
        <Field label="幅"><TextInput type="number" min={4} max={128} value={map.width} onCommit={v => resize(Number(v), map.height)} /></Field>
        <Field label="高さ"><TextInput type="number" min={4} max={128} value={map.height} onCommit={v => resize(map.width, Number(v))} /></Field>
      </div>
      <div className="field"><span className="field-label">時間帯・画面の色調</span>
        <TintEditor value={map.tints} content={content} onChange={v => edit(d => { if (v?.length) d.tints = v; else delete d.tints; })} />
        <span className="field-hint">マップ全体に色を重ねます（夕方・夜・洞窟の暗さ・回想のセピアなど）。「いつ」を決めると、その間だけ重なります</span>
      </div>
      <div className="field"><span className="field-label">明かりと闇・天気</span>
        <LightWeatherEditor light={map.light} weather={map.weather} content={content}
          onLight={v => edit(d => { if (v) d.light = v; else delete d.light; })}
          onWeather={v => edit(d => { if (v) d.weather = v; else delete d.weather; })} />
        <span className="field-hint">暗い夜道をランタンで歩く・ガス灯のまわりだけ明るい・雨や霧。編集中の地図には出ません（試遊で見えます）</span>
      </div>
      <Field label="ランダムエンカウント" hint="1歩ごとの確率。0で無効。対象タイルが空なら全通行可タイル">
        <div className="field-row">
          <TextInput type="number" min={0} max={100} value={Math.round((map.encounters?.rate ?? 0) * 100)} onCommit={v => edit(d => {
            const rate = Math.max(0, Math.min(100, Number(v) || 0)) / 100;
            if (!rate) { delete d.encounters; return; }
            d.encounters = { rate, enemies: d.encounters?.enemies ?? [content.database.enemies[0]?.id ?? "enemy"], tiles: d.encounters?.tiles ?? [] };
          })} />
          <span className="unit">%</span>
        </div>
      </Field>
      {map.encounters && <>
        <Field label="出現する敵">
          <div className="chips">{content.database.enemies.map(enemy => {
            const on = map.encounters!.enemies.includes(enemy.id);
            return <button key={enemy.id} className={`chip ${on ? "is-on" : ""}`} onClick={() => edit(d => { const list = d.encounters!.enemies; d.encounters!.enemies = on ? list.filter(e => e !== enemy.id) : [...list, enemy.id]; if (!d.encounters!.enemies.length) d.encounters!.enemies = [enemy.id]; })}>{enemy.name}</button>;
          })}</div>
        </Field>
        <Field label="対象タイル">
          <div className="chips">{content.tileset.tiles.filter(t => t.passable).map(t => {
            const on = map.encounters!.tiles.includes(t.code);
            return <button key={t.code} className={`chip ${on ? "is-on" : ""}`} onClick={() => edit(d => { const list = d.encounters!.tiles; d.encounters!.tiles = on ? list.filter(c => c !== t.code) : [...list, t.code]; })}>{t.name}</button>;
          })}</div>
        </Field>
      </>}
      <ScriptField key={`script-map-${mapId}`} value={map.script} content={content} store={store} ownerId={`map-${mapId}`} templateFor="world" onChange={r => edit(d => { if (r) d.script = r; else delete d.script; })} />
      <p className="muted small">マップ上をクリックするとタイルや配置物の詳細を表示します。</p>
    </div>;
  }

  function resize(width: number, height: number) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 4 || height < 4 || width > 128 || height > 128) { store.log("warn", "マップの大きさは4〜128で指定してください"); return; }
    const filler = content.tileset.tiles[0]!.code;
    edit(d => {
      d.rows = Array.from({ length: height }, (_, y) => { const row = Array.from(d.rows[y] ?? ""); return Array.from({ length: width }, (_, x) => row[x] ?? filler).join(""); });
      d.layers = (d.layers ?? []).map(l => ({ ...l, rows: Array.from({ length: height }, (_, y) => { const row = Array.from(l.rows[y] ?? ""); return Array.from({ length: width }, (_, x) => row[x] ?? " ").join(""); }) }));
      d.width = width; d.height = height;
    });
    store.log("info", `${mapId} を ${width}×${height} に変更しました。範囲外の配置物は検証エラーになります`);
  }

  if (selection.kind === "cell") {
    const code = Array.from(map.rows[selection.y] ?? "")[selection.x] ?? "";
    const tile = content.tileset.tiles.find(t => t.code === code);
    return <div className="inspector">
      <h3>セル ({selection.x}, {selection.y})</h3>
      <dl className="facts">
        <dt>タイル</dt><dd>{tile?.name ?? "不明"} <code>{code}</code></dd>
        <dt>通行</dt><dd>{tile?.passable ? "可" : tile?.passableWhen ? <>条件付き <code>{JSON.stringify(tile.passableWhen)}</code></> : "不可"}</dd>
      </dl>
      <button className="button" onClick={() => onPlayFrom(selection.x, selection.y)}><Play size={14} /> ここから試遊</button>
      <button className="button" onClick={() => onSelect(null)}>マップ全体の設定を開く（名前・大きさ・時間帯の色・敵の出現）</button>
      <p className="muted small">ここに鍵の扉・お店・仲間などを置くには、上の道具の「しかけ箱」（J）を選んでクリックします。タイルの種類や通行条件は「データ」→ tiles.json で編集します。</p>
    </div>;
  }

  if (selection.kind === "entity" || selection.kind === "region") {
    const isEntity = selection.kind === "entity";
    const item = isEntity ? map.entities.find(e => e.id === selection.id) : map.regions.find(r => r.id === selection.id);
    if (!item) return <div className="inspector"><p className="muted">選択した{isEntity ? "エンティティ" : "領域"}が見つかりません。</p></div>;
    const key = isEntity ? "entities" : "regions";
    return <div className="inspector">
      <div className="inspector-head"><h3>{isEntity ? "エンティティ" : "領域"}: {"name" in item ? item.name : item.label ?? item.id}</h3>
        <button className="icon-button danger" onClick={() => { edit(d => { (d as Record<string, unknown>)[key] = (d[key] as Array<{ id: string }>).filter(e => e.id !== item.id); }); onSelect(null); }} title="削除"><Trash2 size={14} /></button></div>
      <p className="muted small">{isEntity
        ? "states は上から順に、when（条件）を満たす最初の状態が有効になります。どれも満たさなければ消えます。trigger: action（調べる）/ touch（触れる・追いつかれる）/ auto（その状態になった時に1回）/ none。behavior: still / wander / patrol / chase / flee。"
        : "プレイヤーがこの範囲に入る・出る・中を歩く・中で調べる時に効果を実行します。when で有効になる条件を付けられます。条件 inRegion でも参照できます。"}</p>
      {isEntity && <EntityForm store={store} entity={item as Entity} content={content} onChange={v => edit(d => { const i = d.entities.findIndex(e => e.id === item.id); if (i >= 0) d.entities[i] = v; })} />}
      <UsagePanel id={item.id} store={store} onOpenFile={onOpenFile} />
      {isEntity && <div className="side-heading">JSONで直接編集</div>}
      <JsonField<unknown> value={item} schema={(isEntity ? EntitySchema : RegionSchema) as never} rows={18} onCommit={v => { if (!v) return; edit(d => { const list = d[key] as Array<{ id: string }>; const i = list.findIndex(e => e.id === item.id); if (i >= 0) list[i] = v as never; }); const next = v as { id: string; x: number; y: number }; onSelect({ kind: selection.kind, id: next.id, x: next.x, y: next.y }); }} />
      <p className="muted small">フォーカスを外すと検証して保存します。詳しくは docs/customization-guide.md。</p>
    </div>;
  }

  const remove = () => {
    const key = selection.kind === "npc" ? "npcs" : selection.kind === "portal" ? "portals" : "interactables";
    edit(d => { (d as Record<string, unknown>)[key] = (d[key] as Array<{ id: string }>).filter(e => e.id !== selection.id); });
    onSelect(null);
  };
  const header = (title: string) => <div className="inspector-head"><h3>{title}</h3><button className="icon-button danger" onClick={remove} title="削除 (Delete)"><Trash2 size={14} /></button></div>;
  const coords = (x: number, y: number, set: (x: number, y: number) => void) => <div className="field-row">
    <Field label="X"><TextInput type="number" min={0} max={map.width - 1} value={x} onCommit={v => set(Number(v), y)} /></Field>
    <Field label="Y"><TextInput type="number" min={0} max={map.height - 1} value={y} onCommit={v => set(x, Number(v))} /></Field>
  </div>;

  if (selection.kind === "npc") {
    const npc = map.npcs.find(n => n.id === selection.id);
    if (!npc) return <div className="inspector"><p className="muted">選択したNPCが見つかりません。</p></div>;
    const set = (recipe: (n: Npc) => void) => edit(d => { const target = d.npcs.find(n => n.id === npc.id); if (target) recipe(target); });
    return <div className="inspector">
      {header(`NPC: ${npc.name}`)}
      <Field label="ID" hint="セーブ・参照に使う安定ID。変更は慎重に"><TextInput mono value={npc.id} onCommit={v => { set(n => { n.id = v; }); onSelect({ ...selection, id: v }); }} /></Field>
      <Field label="名前"><TextInput value={npc.name} onCommit={v => set(n => { n.name = v; })} /></Field>
      {coords(npc.x, npc.y, (x, y) => { set(n => { n.x = x; n.y = y; }); onSelect({ ...selection, x, y }); })}
      <div className="field-row">
        <Field label="向き"><DirectionSelect value={npc.facing} onChange={v => set(n => { n.facing = v as typeof n.facing; })} /></Field>
        <Field label="スプライト">
          <select value={npc.sprite ?? ""} onChange={e => set(n => { if (e.target.value) n.sprite = e.target.value; else delete n.sprite; })}>
            <option value="">（なし）</option>
            {characters.map(a => <option key={a.id} value={a.id}>{a.id}</option>)}
          </select>
        </Field>
      </div>
      <Field label="会話ルール" hint="上から順に、条件(when)を満たす最初の会話を使います">
        <div className="rule-list">
          {npc.dialogues.map((rule, index) => <div key={index} className="rule">
            <select value={rule.dialogue} onChange={e => set(n => { n.dialogues[index]!.dialogue = e.target.value; })}>
              {Object.values(content.dialogues).map(d => <option key={d.id} value={d.id}>{d.id}（{d.speaker}）</option>)}
            </select>
            <ConditionEditor value={rule.when} content={content} onChange={v => set(n => { if (v) n.dialogues[index]!.when = v; else delete n.dialogues[index]!.when; })} />
            <div className="rule-actions">
              <button className="text-button" disabled={index === 0} onClick={() => set(n => { const [r] = n.dialogues.splice(index, 1); n.dialogues.splice(index - 1, 0, r!); })}>↑</button>
              <button className="text-button" disabled={npc.dialogues.length === 1} onClick={() => set(n => { n.dialogues.splice(index, 1); })}>削除</button>
            </div>
          </div>)}
          <button className="text-button" onClick={() => set(n => { n.dialogues.unshift({ when: { flag: Object.keys(content.project.flags)[0] ?? "flag" }, dialogue: n.dialogues[0]!.dialogue }); })}>＋ 条件付きの会話を先頭に追加</button>
        </div>
      </Field>
      <LinesEditor store={store} content={content} dialogueId={(npc.dialogues.find(d => !d.when) ?? npc.dialogues[0])!.dialogue} />
      <div className="field"><span className="field-label">いる条件（空ならいつもいる）</span><ConditionEditor value={npc.visibleWhen} content={content} onChange={v => set(n => { if (v) n.visibleWhen = v; else delete n.visibleWhen; })} /></div>
      <p className="muted small">選択肢や条件で変わるセリフは「会話・イベント」で書けます。</p>
      <UsagePanel id={npc.id} store={store} onOpenFile={onOpenFile} />
      <details className="raw"><summary>JSON</summary><pre>{JSON.stringify(NpcSchema.parse(npc), null, 2)}</pre></details>
    </div>;
  }

  if (selection.kind === "portal") {
    const portal = map.portals.find(p => p.id === selection.id);
    if (!portal) return <div className="inspector"><p className="muted">選択した出入口が見つかりません。</p></div>;
    const set = (recipe: (p: Portal) => void) => edit(d => { const target = d.portals.find(p => p.id === portal.id); if (target) recipe(target); });
    const target = content.maps[portal.targetMapId];
    return <div className="inspector">
      {header(`出入口: ${portal.id}`)}
      <Field label="ID"><TextInput mono value={portal.id} onCommit={v => { set(p => { p.id = v; }); onSelect({ ...selection, id: v }); }} /></Field>
      {coords(portal.x, portal.y, (x, y) => { set(p => { p.x = x; p.y = y; }); onSelect({ ...selection, x, y }); })}
      <Field label="行き先マップ">
        <select value={portal.targetMapId} onChange={e => set(p => { p.targetMapId = e.target.value; })}>
          {content.project.maps.map(m => <option key={m.id} value={m.id}>{m.title}（{m.id}）</option>)}
        </select>
      </Field>
      <div className="field-row">
        <Field label="到着X"><TextInput type="number" min={0} max={(target?.width ?? 128) - 1} value={portal.targetX} onCommit={v => set(p => { p.targetX = Number(v); })} /></Field>
        <Field label="到着Y"><TextInput type="number" min={0} max={(target?.height ?? 128) - 1} value={portal.targetY} onCommit={v => set(p => { p.targetY = Number(v); })} /></Field>
        <Field label="到着時の向き"><DirectionSelect value={portal.facing ?? "down"} onChange={v => set(p => { p.facing = v as typeof p.facing; })} /></Field>
      </div>
      <div className="field"><span className="field-label">通れる条件（空ならいつも通れる）</span><ConditionEditor value={portal.when} content={content} onChange={v => set(p => { if (v) p.when = v; else delete p.when; })} /></div>
      <UsagePanel id={portal.id} store={store} onOpenFile={onOpenFile} />
    </div>;
  }

  const item = map.interactables.find(i => i.id === selection.id);
  if (!item) return <div className="inspector"><p className="muted">選択した仕掛けが見つかりません。</p></div>;
  const set = (recipe: (i: Interactable) => void) => edit(d => { const target = d.interactables.find(i => i.id === item.id); if (target) recipe(target); });
  const event = content.events[item.event];
  return <div className="inspector">
    {header(`仕掛け: ${item.label}`)}
    <Field label="ID"><TextInput mono value={item.id} onCommit={v => { set(i => { i.id = v; }); onSelect({ ...selection, id: v }); }} /></Field>
    <Field label="名前"><TextInput value={item.label} onCommit={v => set(i => { i.label = v; })} /></Field>
    {coords(item.x, item.y, (x, y) => { set(i => { i.x = x; i.y = y; }); onSelect({ ...selection, x, y }); })}
    <Field label="イベント">
      <select value={item.event} onChange={e => set(i => { i.event = e.target.value; })}>
        {Object.values(content.events).map(ev => <option key={ev.id} value={ev.id}>{ev.label}（{ev.id}）</option>)}
      </select>
    </Field>
    <div className="field-row">
      <Field label="発動"><select value={item.trigger} onChange={e => set(i => { i.trigger = e.target.value as typeof i.trigger; })}><option value="action">調べる</option><option value="touch">踏む</option></select></Field>
      <Field label="見た目"><select value={item.marker} onChange={e => set(i => { i.marker = e.target.value as typeof i.marker; })}>{["sparkle", "sign", "chest", "statue", "none"].map(m => <option key={m} value={m}>{m}</option>)}</select></Field>
      <Field label="通れない"><input type="checkbox" checked={item.solid} onChange={e => set(i => { i.solid = e.target.checked; })} /></Field>
    </div>
    <div className="field"><span className="field-label">ある条件（空ならいつもある）</span><ConditionEditor value={item.visibleWhen} content={content} onChange={v => set(i => { if (v) i.visibleWhen = v; else delete i.visibleWhen; })} /></div>
    {event && <div className="field event-inline">
      <span className="field-label">調べたときに起きること（イベント {event.id}{event.once ? "・1回だけ" : ""}）</span>
      {event.when && <span className="field-hint">条件つきのイベントです（条件に合わないときは別のことが起きます）。くわしくは「会話・イベント」で</span>}
      <EffectListEditor value={event.effects} content={content} onChange={v => store.updateJson<{ events: Array<{ id: string; effects: unknown[] }> }>(content.project.eventsPath, d => { const ev = d.events.find(x => x.id === event.id); if (ev) ev.effects = v; })} />
    </div>}
    <UsagePanel id={item.id} store={store} onOpenFile={onOpenFile} />
  </div>;
}

/** The lines of an NPC's usual dialogue, one per line (plain lines only; others are edited on the 会話 screen). */
function LinesEditor({ store, content, dialogueId }: { store: ProjectStore; content: GameContent; dialogueId: string }) {
  const dialogue = content.dialogues[dialogueId];
  const plain = dialogue?.lines.every(l => typeof l === "string");
  const text = plain ? (dialogue!.lines as string[]).join("\n") : "";
  const [draft, setDraft] = useState(text);
  useEffect(() => setDraft(text), [text]);
  if (!dialogue) return null;
  if (!plain) return <p className="muted small">セリフ（{dialogue.id}）には表情や条件つきの行があるので、「会話・イベント」で直してください。</p>;
  const commit = () => {
    const lines = draft.split("\n").map(l => l.trim()).filter(Boolean);
    if (!lines.length || lines.join("\n") === text) return;
    store.updateJson<{ dialogues: Array<{ id: string; lines: unknown[] }> }>(content.project.dialoguesPath, d => { const x = d.dialogues.find(y => y.id === dialogue.id); if (x) x.lines = lines; });
    try { localStorage.setItem(`rpg-studio:lines-edited:${content.project.id}`, String(Date.now())); } catch { /* only for はじめての5分 */ }
  };
  return <label className="field"><span className="field-label">セリフ（1行ずつ。話す人: {dialogue.speaker}）</span>
    <textarea rows={Math.min(8, Math.max(3, draft.split("\n").length + 1))} value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit} />
    <span className="field-hint">ほかの人と同じ会話を使っているときは、そちらも変わります</span>
  </label>;
}
