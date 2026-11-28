/**
 * AIで作った絵を整える: ChatGPT などの画像生成は、指定より大きく（例 1254×1254）、マスも少しずつずれた
 * スプライトシートを返すことが多い。これを工房の形（歩く絵・攻撃 64×64 の4×4、顔 96×96 の5×1）にそろえる。
 * - 背景が透明でなければ、ふちから続く同じ色の背景を消す（白・黒・#FF00FF など）
 * - 半透明のもやは消し、残りは不透明にする
 * - マスに切り分け、同じ倍率で縮める（各マスのドットの中央値の色を使うので、ドットがつぶれにくい）
 * - 歩く絵・攻撃は行（向き）ごとに足元と左右の位置をそろえ、行の中の動き（上下・前後）は残す
 * 純粋関数（RGBA → RGBA）。CLI（rpg art tidy）と工房の両方で使う。
 */
export interface Rgba { width: number; height: number; data: Uint8ClampedArray | Uint8Array }
export type TidyKind = "walk" | "attack" | "portrait";
export const TIDY_LAYOUT: Record<TidyKind, { cols: number; rows: number; frameW: number; frameH: number; label: string }> = {
  walk: { cols: 4, rows: 4, frameW: 64, frameH: 64, label: "歩く絵（4方向×4コマ、64×64）" },
  attack: { cols: 4, rows: 4, frameW: 64, frameH: 64, label: "攻撃のコマ（4方向×4コマ、64×64）" },
  portrait: { cols: 5, rows: 1, frameW: 96, frameH: 96, label: "顔グラフィック（表情5つ、96×96）" },
};

const idx = (img: Rgba, x: number, y: number) => (y * img.width + x) * 4;

/** Copies the picture with every pixel either fully opaque or fully transparent (faint haze removed). */
function binarized(img: Rgba, threshold = 110): Rgba {
  const data = new Uint8ClampedArray(img.data);
  for (let i = 3; i < data.length; i += 4) data[i] = data[i]! >= threshold ? 255 : 0;
  return { width: img.width, height: img.height, data };
}

/** Removes a flat background (the colour at the corners) that touches the border, within `tolerance`. */
export function removeFlatBackground(img: Rgba, tolerance = 48): Rgba {
  const out = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
  const { width: w, height: h, data } = out;
  const corner = [0, idx(out, w - 1, 0), idx(out, 0, h - 1), idx(out, w - 1, h - 1)].find(i => data[i + 3]! > 0);
  if (corner === undefined) return out; // already transparent at the corners
  const br = data[corner]!, bg = data[corner + 1]!, bb = data[corner + 2]!;
  const near = (i: number) => data[i + 3]! > 0 && Math.abs(data[i]! - br) + Math.abs(data[i + 1]! - bg) + Math.abs(data[i + 2]! - bb) <= tolerance * 3;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => { const p = y * w + x; if (!seen[p]) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const p = stack.pop()!;
    const i = p * 4;
    if (data[i + 3] === 0 || near(i)) {
      data[i + 3] = 0;
      const x = p % w, y = (p - x) / w;
      if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1);
    }
  }
  return out;
}

interface Box { x0: number; y0: number; x1: number; y1: number }
function contentBox(img: Rgba, cx0: number, cy0: number, cw: number, ch: number): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = cy0; y < cy0 + ch; y++) for (let x = cx0; x < cx0 + cw; x++) if (img.data[idx(img, x, y) + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}
const median = (a: number[]) => { a.sort((p, q) => p - q); return a[a.length >> 1] ?? 0; };

/** Tidies an AI-made sheet into the studio's layout. Returns the sheet and notes about what was done. */
export function tidySheet(src: Rgba, kind: TidyKind): { image: Rgba; notes: string[] } {
  const L = TIDY_LAYOUT[kind];
  const notes: string[] = [];
  let img = binarized(src);
  const cornerOpaque = [idx(img, 0, 0), idx(img, img.width - 1, 0), idx(img, 0, img.height - 1), idx(img, img.width - 1, img.height - 1)].some(i => img.data[i + 3]);
  if (cornerOpaque) { img = binarized(removeFlatBackground(src)); notes.push("背景を消しました"); }
  const cw = Math.floor(img.width / L.cols), ch = Math.floor(img.height / L.rows);
  const boxes: Array<Box | null> = [];
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) boxes.push(contentBox(img, c * cw, r * ch, cw, ch));
  const present = boxes.filter((b): b is Box => Boolean(b));
  if (!present.length) throw new Error("絵が見つかりません（背景だけの画像のようです）");

  // One scale for the whole sheet, so the character keeps its size in every frame.
  const margin = kind === "portrait" ? 2 : 3;
  const refBoxes = kind === "attack" ? boxes.filter((b, i) => b && (i % L.cols === 0 || i % L.cols === L.cols - 1)) as Box[] : present;
  const maxH = Math.max(...refBoxes.map(b => b.y1 - b.y0 + 1)), maxW = Math.max(...refBoxes.map(b => b.x1 - b.x0 + 1));
  const scale = Math.min((L.frameH - margin * 2) / maxH, (L.frameW - margin * (kind === "portrait" ? 2 : 1)) / maxW * (kind === "portrait" ? 1 : 1.35), L.frameW / cw * 1.6);
  notes.push(`1マス ${cw}×${ch} を ${L.frameW}×${L.frameH} に（${(1 / scale).toFixed(1)}分の1）`);

  // Anchors: per row (direction) for walk/attack, per cell for portraits. Feet / shoulders go to the bottom.
  const anchors: Array<{ cx: number; bottom: number }> = [];
  for (let r = 0; r < L.rows; r++) {
    const row = boxes.slice(r * L.cols, (r + 1) * L.cols);
    const ref = (kind === "attack" ? [row[0], row[L.cols - 1]] : row).filter((b): b is Box => Boolean(b));
    for (let c = 0; c < L.cols; c++) {
      const b = row[c];
      if (kind === "portrait" || !ref.length) anchors.push(b ? { cx: (b.x0 + b.x1 + 1) / 2 - c * cw, bottom: b.y1 + 1 - r * ch } : { cx: cw / 2, bottom: ch });
      else anchors.push({ cx: median(ref.map(x => (x.x0 + x.x1 + 1) / 2 - row.indexOf(x) * cw)), bottom: Math.max(...ref.map(x => x.y1 + 1)) - r * ch });
    }
  }

  const out = { width: L.cols * L.frameW, height: L.rows * L.frameH, data: new Uint8ClampedArray(L.cols * L.frameW * L.rows * L.frameH * 4) };
  const step = 1 / scale;
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
    const a = anchors[r * L.cols + c]!;
    const ox = c * cw, oy = r * ch;
    for (let ty = 0; ty < L.frameH; ty++) for (let tx = 0; tx < L.frameW; tx++) {
      // source block for this target pixel
      const sx0 = ox + a.cx + (tx - L.frameW / 2) * step, sy0 = oy + a.bottom + (ty - (L.frameH - margin)) * step;
      const xs = Math.max(ox, Math.floor(sx0)), xe = Math.min(ox + cw, Math.ceil(sx0 + step));
      const ys = Math.max(oy, Math.floor(sy0)), ye = Math.min(oy + ch, Math.ceil(sy0 + step));
      if (xe <= xs || ye <= ys) continue;
      const rs: number[] = [], gs: number[] = [], bs: number[] = [];
      let total = 0;
      for (let y = ys; y < ye; y++) for (let x = xs; x < xe; x++) {
        total++;
        const i = idx(img, x, y);
        if (!img.data[i + 3]) continue;
        rs.push(img.data[i]!); gs.push(img.data[i + 1]!); bs.push(img.data[i + 2]!);
      }
      if (rs.length * 2 < total) continue;
      const o = ((r * L.frameH + ty) * out.width + c * L.frameW + tx) * 4;
      out.data[o] = median(rs); out.data[o + 1] = median(gs); out.data[o + 2] = median(bs); out.data[o + 3] = 255;
    }
  }
  const colors = reducePalette(out, 128);
  if (colors) notes.push(`色数を ${colors} 色にまとめました`);
  return { image: out, notes };
}

/**
 * Fewer colours (median cut): AI pictures carry slight colour noise; pixel art reads better (and the PNG is
 * much smaller) with a limited palette. Returns the number of colours, or 0 when nothing had to change.
 */
export function reducePalette(img: Rgba, max = 128): number {
  const counts = new Map<number, number>();
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3]) { const c = (img.data[i]! << 16) | (img.data[i + 1]! << 8) | img.data[i + 2]!; counts.set(c, (counts.get(c) ?? 0) + 1); }
  if (counts.size <= max) return 0;
  type Bucket = Array<[number, number]>; // [colour, count]
  const channel = (c: number, k: number) => (c >> (16 - k * 8)) & 255;
  let buckets: Bucket[] = [[...counts]];
  while (buckets.length < max) {
    // split the bucket with the widest channel range (weighted by size)
    let best = -1, bestScore = -1, bestK = 0;
    buckets.forEach((b, i) => {
      if (b.length < 2) return;
      for (let k = 0; k < 3; k++) { let lo = 255, hi = 0; for (const [c] of b) { const v = channel(c, k); if (v < lo) lo = v; if (v > hi) hi = v; } const score = (hi - lo) * Math.log2(b.length + 1); if (score > bestScore) { bestScore = score; best = i; bestK = k; } }
    });
    if (best < 0) break;
    const b = buckets[best]!.sort((p, q) => channel(p[0], bestK) - channel(q[0], bestK));
    const total = b.reduce((s, [, n]) => s + n, 0);
    let acc = 0, cut = 1;
    for (let i = 0; i < b.length - 1; i++) { acc += b[i]![1]; if (acc * 2 >= total) { cut = i + 1; break; } }
    buckets = [...buckets.slice(0, best), b.slice(0, cut), b.slice(cut), ...buckets.slice(best + 1)];
  }
  const map = new Map<number, number>();
  for (const b of buckets) {
    let r = 0, g = 0, bl = 0, n = 0;
    for (const [c, k] of b) { r += channel(c, 0) * k; g += channel(c, 1) * k; bl += channel(c, 2) * k; n += k; }
    const avg = (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(bl / n);
    for (const [c] of b) map.set(c, avg);
  }
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3]) { const m = map.get((img.data[i]! << 16) | (img.data[i + 1]! << 8) | img.data[i + 2]!)!; img.data[i] = (m >> 16) & 255; img.data[i + 1] = (m >> 8) & 255; img.data[i + 2] = m & 255; }
  return buckets.length;
}
