import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { tidySheet, removeFlatBackground, reducePalette, cellRanges } from "./artgen/tidy";
import { decodePng } from "./artgen/png";

/** A W×H RGBA picture filled with one colour. */
function canvas(w: number, h: number, rgba: [number, number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
  return { width: w, height: h, data };
}
function rect(img: { width: number; data: Uint8ClampedArray }, x0: number, y0: number, w: number, h: number, rgb: [number, number, number]) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) img.data.set([...rgb, 255], (y * img.width + x) * 4);
}
const alphaAt = (img: { width: number; data: Uint8ClampedArray | Uint8Array }, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3]!;

describe("AIで作った絵を整える", () => {
  it("大きくずれたシート（白い背景）を、64×64 の4×4にそろえる。背景は消え、行ごとに足元がそろう", () => {
    const src = canvas(640, 640, [250, 250, 250, 255]);
    // 16 figures, each 40×90, placed a little off-centre in their 160px cells; a raised foot in frames 1 and 3
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const ox = c * 160 + 50 + (r % 2) * 9, oy = r * 160 + 40 + r * 3;
      rect(src, ox, oy, 40, 70, [40, 60, 160]); // body
      rect(src, ox + 5, oy + 70, 12, c % 2 ? 14 : 20, [90, 60, 40]); // left leg (shorter when lifted)
      rect(src, ox + 23, oy + 70, 12, 20, [90, 60, 40]); // right leg
    }
    const { image, notes } = tidySheet(src, "walk");
    expect([image.width, image.height]).toEqual([256, 256]);
    expect(notes.join()).toContain("背景を消しました");
    expect(alphaAt(image, 0, 0)).toBe(0);
    // Every frame's lowest opaque row is the same (the feet line), and the figure is roughly centred.
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      let bottom = -1, x0 = 99, x1 = -1;
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (alphaAt(image, c * 64 + x, r * 64 + y)) { bottom = Math.max(bottom, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      expect(bottom, `frame ${r},${c}`).toBe(60);
      expect(Math.abs((x0 + x1 + 1) / 2 - 32)).toBeLessThanOrEqual(2);
    }
  });

  it("顔グラフィックの帯を 96×96 の5つにする。透明な背景はそのまま", () => {
    const src = canvas(1000, 300, [0, 0, 0, 0]);
    for (let k = 0; k < 5; k++) { rect(src, k * 200 + 40, 30, 120, 240, [230, 190, 160]); rect(src, k * 200 + 70, 90, 10, 10, [20, 20, 30]); }
    const { image } = tidySheet(src, "portrait");
    expect([image.width, image.height]).toEqual([480, 96]);
    for (let k = 0; k < 5; k++) expect(alphaAt(image, k * 96 + 48, 60)).toBe(255);
    expect(alphaAt(image, 2, 2)).toBe(0);
  });

  it("間隔が均等でない顔の並びでも、すき間で区切るので隣の顔が写り込まない", () => {
    const src = canvas(1000, 200, [0, 0, 0, 0]);
    // five faces, 120px wide, unevenly spaced: equal 200px cells would cut the 2nd and 5th
    const starts = [10, 165, 400, 610, 860];
    for (const x of starts) { rect(src, x, 20, 120, 170, [230, 190, 160]); rect(src, x + 30, 60, 10, 10, [20, 20, 30]); }
    const ranges = cellRanges(src, "x", 5);
    starts.forEach((x, i) => { expect(ranges[i]![0]).toBeLessThanOrEqual(x); expect(ranges[i]![1]).toBeGreaterThanOrEqual(x + 120); });
    const { image } = tidySheet(src, "portrait");
    // each 96×96 face has a clear (transparent) column at both edges: nothing of the neighbours
    for (let k = 0; k < 5; k++) for (const x of [0, 95]) {
      let any = false;
      for (let y = 0; y < 96; y++) if (alphaAt(image, k * 96 + x, y)) any = true;
      expect(any, `face ${k} edge ${x}`).toBe(false);
    }
  });

  it("背景消しは、ふちから続く同じ色だけを消す（中の同じ色は残る）", () => {
    const src = canvas(20, 20, [255, 0, 255, 255]);
    rect(src, 5, 5, 10, 10, [0, 0, 0]);
    rect(src, 8, 8, 4, 4, [255, 0, 255]); // enclosed magenta stays
    const out = removeFlatBackground(src);
    expect(alphaAt(out, 0, 0)).toBe(0);
    expect(alphaAt(out, 9, 9)).toBe(255);
  });

  it("色数を減らす（グラデーションを128色以内に）", () => {
    const src = canvas(64, 64, [0, 0, 0, 255]);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) src.data.set([x * 4, y * 4, (x + y) * 2, 255], (y * 64 + x) * 4);
    expect(reducePalette(src, 128)).toBe(128);
    const set = new Set<number>();
    for (let i = 0; i < src.data.length; i += 4) set.add((src.data[i]! << 16) | (src.data[i + 1]! << 8) | src.data[i + 2]!);
    expect(set.size).toBeLessThanOrEqual(128);
  });

  it("画風の見本（主人公）: 一覧のファイルがそろい、大きさが工房の形になっている", () => {
    const dir = path.resolve(__dirname, "../../../studio/public/samples/heroes");
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, "heroes.json"), "utf8")) as { provenance: { sourceId: string }; sets: Array<{ id: string; walk: string; face: string; attack: string }> };
    expect(manifest.provenance.sourceId).toBe("ai-image");
    expect(new Set(manifest.sets.map(s => s.id)).size).toBe(manifest.sets.length);
    for (const s of manifest.sets) {
      for (const [file, w, h] of [[s.walk, 256, 256], [s.attack, 256, 256], [s.face, 480, 96]] as const) {
        const png = decodePng(fs.readFileSync(path.join(dir, file)));
        expect([png.w, png.h], file).toEqual([w, h]);
      }
    }
  });
});
