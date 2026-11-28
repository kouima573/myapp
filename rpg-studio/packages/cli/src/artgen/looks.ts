/**
 * 画風（look）: 同じ部品指定（CharacterSpec）から、タッチの違う絵を描き分ける。
 * どれもジャンルで広く共通する描き方の約束ごと（頭身・陰影の段数・色数・ふちの色）で作り分けており、
 * 特定の作品のキャラクターや絵をまねたものではない。ゲーム機の名前は使わない（「8ビット風」「16ビット風」）。
 */
import { Img, type Color } from "./core";

export const LOOKS = ["classic", "retro", "chibi", "tall", "dark", "action", "legacy"] as const;
export type Look = (typeof LOOKS)[number];

export interface LookInfo { label: string; short: string; feature: string; mood: string; suits: string }
export const LOOK_INFO: Record<Look, LookInfo> = {
  classic: { label: "王道（16ビット風）", short: "王道", feature: "ほどよい陰影と色数", mood: "王道・冒険譚", suits: "シナリオ重視のRPG・長編（標準）" },
  retro: { label: "レトロ（8ビット風）", short: "レトロ", feature: "粗いドット・少ない色・黒いふち", mood: "レトロ・懐かしい", suits: "レトロRPG・短編・実験的な作品" },
  chibi: { label: "ちびキャラ（かわいい）", short: "ちび", feature: "2頭身・大きな目", mood: "明るい・ポップ", suits: "会話の多い作品・日常系・ライトなRPG" },
  tall: { label: "頭身高め（リアル寄り）", short: "リアル寄り", feature: "小さめの頭・長い手足・鋭い顔", mood: "落ち着いた・ドラマチック", suits: "本格RPG・世界観を見せたい作品" },
  dark: { label: "ダーク（渋め・重厚）", short: "ダーク", feature: "くすんだ暗い色・重い陰影", mood: "陰鬱・シリアス", suits: "ダークファンタジー・ミステリー・人間ドラマ" },
  action: { label: "アクション（動き重視）", short: "アクション", feature: "大きな歩幅・攻撃の斬撃エフェクトが強め", mood: "爽快・アクション重視", suits: "アクションRPG・戦闘が中心の作品" },
  legacy: { label: "旧スタイル（ざらっとした陰影）", short: "旧", feature: "ディザの陰影・黒いふち", mood: "—", suits: "以前の工房で作った絵と揃えたいとき" },
};
/** For pickers: label only. */
export const LOOK_LABELS: Record<Look, string> = Object.fromEntries(LOOKS.map(l => [l, LOOK_INFO[l].label])) as Record<Look, string>;

const rgbOf = (c: Color) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;

/** Half size: each 2×2 block becomes one pixel (the most common opaque colour; empty when fewer than 2 are opaque). */
export function downsample2(img: Img): Img {
  const out = new Img(Math.floor(img.w / 2), Math.floor(img.h / 2));
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    const counts = new Map<Color, number>();
    let opaque = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const sx = x * 2 + dx, sy = y * 2 + dy;
      if (img.alpha(sx, sy) < 128) continue;
      opaque++;
      const c = img.get(sx, sy);
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    if (opaque < 2) continue;
    let best: Color = 0, n = -1, bestLum = 999;
    for (const [c, k] of counts) { const [r, g, b] = rgbOf(c); const lum = r * 0.3 + g * 0.59 + b * 0.11; if (k > n || (k === n && lum < bestLum)) { best = c; n = k; bestLum = lum; } }
    out.set(x, y, best);
  }
  return out;
}

/** Double size with crisp pixels. */
export function upsample2(img: Img): Img {
  const out = new Img(img.w * 2, img.h * 2);
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) { const sx = x >> 1, sy = y >> 1; const a = img.alpha(sx, sy); if (a) out.set(x, y, img.get(sx, sy), a); }
  return out;
}

/** Fewer colours: the two closest colours are merged (into the more common one) until at most `max` remain. */
export function quantize(img: Img, max: number): Img {
  const counts = new Map<Color, number>();
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.alpha(x, y)) { const c = img.get(x, y); counts.set(c, (counts.get(c) ?? 0) + 1); }
  const map = new Map<Color, Color>([...counts.keys()].map(c => [c, c]));
  const live = new Map(counts);
  const dist = (a: Color, b: Color) => { const [ar, ag, ab] = rgbOf(a), [br, bg, bb] = rgbOf(b); return (ar - br) ** 2 * 0.3 + (ag - bg) ** 2 * 0.59 + (ab - bb) ** 2 * 0.11; };
  while (live.size > max) {
    const list = [...live.keys()];
    let pa = list[0]!, pb = list[1]!, best = Infinity;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const d = dist(list[i]!, list[j]!); if (d < best) { best = d; pa = list[i]!; pb = list[j]!; } }
    const [keep, drop] = live.get(pa)! >= live.get(pb)! ? [pa, pb] : [pb, pa];
    live.set(keep, live.get(keep)! + live.get(drop)!);
    live.delete(drop);
    for (const [k, v] of map) if (v === drop) map.set(k, keep);
  }
  const out = new Img(img.w, img.h);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) { const a = img.alpha(x, y); if (a) out.set(x, y, map.get(img.get(x, y))!, a); }
  return out;
}

/** Colour grading for the dark look: less saturation, a little darker, shadows pulled towards a cool purple. */
export function gradeDark(img: Img, amount = 1) {
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const a = img.alpha(x, y);
    if (!a) continue;
    const [r, g, b] = rgbOf(img.get(x, y));
    const lum = r * 0.3 + g * 0.59 + b * 0.11;
    // Skin-like warm light colours keep most of their warmth (grey skin looks sickly); everything else gets muted.
    const warmSkin = r > g && g > b && lum > 110 && r - b > 40;
    const sat = 1 - (warmSkin ? 0.15 : 0.45) * amount, dark = 1 - (warmSkin ? 0.08 : 0.16) * amount;
    const shadowPull = Math.max(0, 1 - lum / 160) * 0.35 * amount;
    const mixTo = (v: number, l: number, t: number) => Math.round(Math.max(0, Math.min(255, (l + (v - l) * sat) * dark * (1 - shadowPull) + t * shadowPull)));
    img.set(x, y, (mixTo(r, lum, 46) << 16) | (mixTo(g, lum, 38) << 8) | mixTo(b, lum, 70), a);
  }
}

/** A little more saturation (the action look). */
export function vivid(img: Img, amount = 0.2) {
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const a = img.alpha(x, y);
    if (!a) continue;
    const [r, g, b] = rgbOf(img.get(x, y));
    const lum = r * 0.3 + g * 0.59 + b * 0.11;
    const f = (v: number) => Math.round(Math.max(0, Math.min(255, lum + (v - lum) * (1 + amount))));
    img.set(x, y, (f(r) << 16) | (f(g) << 8) | f(b), a);
  }
}
