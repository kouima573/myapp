/** Saves an image made by the built-in generator into the project and records it in assets.json (内蔵ジェネレーター製・MIT). */
import type { AssetEntry, GameContent } from "@rpg/schema";
import type { Img } from "../../../packages/cli/src/artgen/core";
import { rgbaToPngBlob } from "./renderInBrowser";
import type { ProjectStore } from "./useProject";

export async function registerGenerated(store: ProjectStore, content: GameContent, o: {
  assetId: string; path: string; kind: AssetEntry["kind"]; img: Img; note: string; generator: Record<string, string | number | boolean>;
  grid: Pick<AssetEntry, "tileWidth" | "tileHeight" | "columns" | "rows" | "frameDurationMs" | "frameOrder" | "loop">;
}): Promise<AssetEntry> {
  if (!store.source.saveImage) throw new Error("この環境では画像を保存できません");
  const exists = content.assets.assets.some(a => a.id === o.assetId);
  const blob = await rgbaToPngBlob({ width: o.img.w, height: o.img.h, data: o.img.data });
  const expected = exists && store.source.assetHash ? await store.source.assetHash(o.path) : "";
  const saved = await store.source.saveImage(o.path, blob, expected);
  if (!saved.ok) throw new Error(saved.error);
  const entry: AssetEntry = {
    id: o.assetId, path: o.path, kind: o.kind, mimeType: "image/png", bytes: saved.bytes, source: "RPGシステム工房の内蔵ジェネレーター",
    license: "MIT（RPGシステム工房の内蔵ジェネレーター。オリジナル生成物）", origin: "generated", sourceId: "builtin-art", creditRequired: false, redistributable: true,
    notes: o.note, generator: o.generator, ...o.grid,
  };
  store.updateJson<{ assets: AssetEntry[] }>(content.project.assetsPath, data => { data.assets = [...data.assets.filter(a => a.id !== o.assetId), entry]; });
  return entry;
}

export function drawImg(canvas: HTMLCanvasElement | null, img: Img, scale = 1, dx = 0, dy = 0, crop?: { x: number; y: number; w: number; h: number }) {
  if (!canvas) return;
  const tmp = document.createElement("canvas"); tmp.width = img.w; tmp.height = img.h;
  tmp.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.w, img.h), 0, 0);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  const c = crop ?? { x: 0, y: 0, w: img.w, h: img.h };
  ctx.drawImage(tmp, c.x, c.y, c.w, c.h, dx, dy, c.w * scale, c.h * scale);
}

/** Picture grids for the AI-picture importer (same layouts as `rpg art tidy`). */
export const AI_KIND: Record<"walk" | "attack" | "portrait", { kind: AssetEntry["kind"]; folder: string; grid: Pick<AssetEntry, "tileWidth" | "tileHeight" | "columns" | "rows" | "frameDurationMs" | "frameOrder" | "loop"> }> = {
  walk: { kind: "character", folder: "characters", grid: { tileWidth: 64, tileHeight: 64, columns: 4, rows: 4, frameDurationMs: 160, frameOrder: [0, 1, 2, 3], loop: true } },
  attack: { kind: "animation", folder: "animations", grid: { tileWidth: 64, tileHeight: 64, columns: 4, rows: 4, frameDurationMs: 90, loop: false } },
  portrait: { kind: "portrait", folder: "portraits", grid: { tileWidth: 96, tileHeight: 96, columns: 5, rows: 1 } },
};

/**
 * Before adding AI-made pictures: a project marked "shareable" (a template whose files may be handed out) cannot hold
 * files that may not be redistributed, and the ai-image source must be on. Asks the person; false = they said no.
 */
export function prepareForAiPictures(store: ProjectStore, content: GameContent): boolean {
  const policy = content.project.assetPolicy;
  if (policy.shareable && !window.confirm("この作品は「共有用」（素材ごと配れるひな形）の設定になっています。AIで作った絵を入れるには、共有用の設定を外す必要があります。外しますか？（自分のゲームとして作るなら外して大丈夫です）")) return false;
  if (policy.shareable || policy.sources["ai-image"] === false) store.updateJson<Record<string, unknown>>("project.json", p => {
    const pol = { ...((p.assetPolicy as Record<string, unknown> | undefined) ?? {}) };
    pol.shareable = false;
    pol.sources = { ...((pol.sources as Record<string, boolean> | undefined) ?? {}), "ai-image": true };
    p.assetPolicy = pol;
  });
  return true;
}

/**
 * Saves a picture made with an AI image service (ChatGPT など) and records where it came from (sourceId ai-image).
 * Selling a game with it stays 「要確認」 until the person reads the service's terms and records commercial
 * (here with `confirmed`, or later on the 素材 screen).
 */
export async function registerAiPicture(store: ProjectStore, content: GameContent, o: {
  assetId: string; type: "walk" | "attack" | "portrait"; blob: Blob; tool: string; note: string; confirmed?: boolean;
}): Promise<AssetEntry> {
  if (!store.source.saveImage) throw new Error("この環境では画像を保存できません");
  const k = AI_KIND[o.type];
  const path = `assets/${k.folder}/${o.assetId}.png`;
  const exists = content.assets.assets.find(a => a.id === o.assetId);
  const expected = exists && store.source.assetHash ? await store.source.assetHash(exists.path) : "";
  const saved = await store.source.saveImage(exists?.path ?? path, o.blob, expected);
  if (!saved.ok) throw new Error(saved.error);
  const entry: AssetEntry = {
    id: o.assetId, path: exists?.path ?? path, kind: k.kind, mimeType: "image/png", bytes: saved.bytes, source: o.tool,
    license: `${o.tool} の利用規約に従う`, origin: "generated", sourceId: "ai-image", creditRequired: false, redistributable: false,
    notes: o.note, generator: { tool: o.tool, tidied: true }, ...k.grid,
    ...(o.confirmed ? { commercial: true, termsCheckedAt: new Date().toISOString().slice(0, 10) } : {}),
  };
  store.updateJson<{ assets: AssetEntry[] }>(content.project.assetsPath, data => { data.assets = [...data.assets.filter(a => a.id !== o.assetId), entry]; });
  return entry;
}
