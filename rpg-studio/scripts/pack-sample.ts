// 見本作のプロジェクトを、ブラウザ版の工房で開けるZIPにする（公開サイトの samples/ に置く）。
// 原作の書き出し（source/）は入れない: ゲームを遊ぶ・中を見るのに要らず、原作のシナリオそのものは公開しないため。
// 使い方: tsx scripts/pack-sample.ts projects/lock-on-the-ripper dist/samples/lock-on-the-ripper.zip
import fs from "node:fs/promises";
import path from "node:path";
import { writeZip, type ZipEntry } from "../packages/schema/src/zip";

const [projectDir, outFile] = process.argv.slice(2);
if (!projectDir || !outFile) { console.error("使い方: tsx scripts/pack-sample.ts <projectDir> <out.zip>"); process.exit(2); }
const EXCLUDE = new Set(["source", "node_modules", ".DS_Store"]);
const id = path.basename(path.resolve(projectDir));
const entries: ZipEntry[] = [];
async function walk(dir: string, rel: string) {
  for (const e of (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (EXCLUDE.has(e.name) || e.name.startsWith(".")) continue;
    const full = path.join(dir, e.name), name = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) await walk(full, name);
    else entries.push({ name: `${id}/${name}`, data: new Uint8Array(await fs.readFile(full)) });
  }
}
await walk(path.resolve(projectDir), "");
await fs.mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
const zip = writeZip(entries);
await fs.writeFile(outFile, zip);
console.log(`OK sample: ${outFile}（${entries.length}ファイル、${(zip.length / 1024 / 1024).toFixed(1)}MB）`);
