// ファイル版の工房: `vite build --mode file` の結果を、ダブルクリックで開く1つのHTMLにして、配布用のZIPを作る。
// 出力: dist/file/RPGシステム工房-v<版>.zip（中に RPGシステム工房.html と はじめにお読みください.txt）
// 使い方: pnpm build:file
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { crc32 } from "../packages/schema/src/zip";

/** A ZIP with deflate-compressed entries (Windows Explorer and macOS open it), UTF-8 names. */
function deflateZip(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const e of entries) {
    const name = enc.encode(e.name), crc = crc32(e.data), packed = new Uint8Array(deflateRawSync(e.data, { level: 9 }));
    const local = new Uint8Array(30), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 8, true); lv.setUint16(10, time, true); lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, packed.length, true); lv.setUint32(22, e.data.length, true); lv.setUint16(26, name.length, true);
    parts.push(local, name, packed);
    const cd = new Uint8Array(46), cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 8, true); cv.setUint16(12, time, true); cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, packed.length, true); cv.setUint32(24, e.data.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
    central.push(cd, name);
    offset += local.length + name.length + packed.length;
  }
  const cdSize = central.reduce((n, b) => n + b.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22);
  let at = 0;
  for (const c of [...parts, ...central, end]) { out.set(c, at); at += c.length; }
  return out;
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const built = path.join(root, "dist", "file-build");
const outDir = path.join(root, "dist", "file");
const readme = await fs.readFile(path.join(root, "README.md"), "utf8");
const version = readme.match(/^# .*?(v\d+(?:\.\d+)+)/m)?.[1] ?? "";
const builtAt = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

let html = await fs.readFile(path.join(built, "index.html"), "utf8");
const scriptTag = html.match(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/);
const styleTag = html.match(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/);
if (!scriptTag) throw new Error("ビルドの index.html に JavaScript が見つかりません");
const files = await fs.readdir(path.join(built, "assets"));
if (files.filter(f => f.endsWith(".js")).length !== 1) throw new Error(`JavaScript が1つにまとまっていません: ${files.join(", ")}`);
let js = await fs.readFile(path.join(built, scriptTag[1]!), "utf8");
const css = styleTag ? await fs.readFile(path.join(built, styleTag[1]!), "utf8") : "";
for (const [name, code] of [["JavaScript", js], ["CSS", css]] as const) {
  if (/["'(]\.\/assets\//.test(code)) throw new Error(`${name} がまだ外のファイルを読んでいます（./assets/…）。素材を埋め込めていません`);
}
// Inside an inline <script>, "</script" would end the element early: write it as "<\/script" (the same text for JavaScript).
js = js.replace(/<\/script/gi, "<\\/script");
if (js.includes("<!--")) js = js.replace(/<!--/g, "<\\!--");

const favicon = await fs.readFile(path.join(root, "studio", "public", "favicon.svg"));
html = html
  .replace(scriptTag[0], () => `<script type="module">${js}</script>`)
  .replace(styleTag?.[0] ?? "\u0000", () => `<style>${css}</style>`)
  .replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${favicon.toString("base64")}" />`)
  .replace(/\s*<link rel="manifest"[^>]*>/, "")
  .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, "")
  .replace(/\s*<meta name="(apple-mobile-web-app-[a-z-]+|mobile-web-app-capable)"[^>]*>/g, "")
  .replace("</head>", `  <meta name="rpg-studio-edition" content="file ${version} ${builtAt}" />\n  </head>`);

const guide = `RPGシステム工房 ${version}（ファイル版）
ビルド: ${builtAt}（日本時間）

思いついたゲームを形にする工房です。インストールは要りません。ネットにつながっていなくても使えます。

■ 使い方
1. このZIPを、好きなフォルダに展開します（ZIPの中のまま開かないでください）
2. 「RPGシステム工房.html」をダブルクリックします
   ・Chrome か Edge で開いてください（動きを確かめているのはこの2つです）
   ・別のブラウザで開いてしまったときは、ファイルを右クリック →「プログラムから開く」で Chrome か Edge を選びます
3. 「どんなゲームを作りたい？」に、作りたいゲームをひとことで書いて始めます
   見本作「lock-on the ripper」は、スタート画面の「見本作」から遊んだり、中を見たりできます

■ 作ったものの保存
・保存ボタンはありません。変えるたびに、すぐ自動で保存されます
・保存先は、このファイルを開いたブラウザの中です（パソコンのフォルダには書きません。どこにも送られません）
・閉じても、電源を切っても大丈夫です。次にこのファイルを同じブラウザで開くと、続きから始まります
・ファイルを別のフォルダに移しても、新しい版のファイルに替えても、同じブラウザなら作ったものはそのまま残ります
・ブラウザの外に残す方法は、工房の「ZIPに書き出す」だけです。区切りのいい所で書き出しておくと安心です
・ほかのパソコンで続けるときは、このファイルと書き出したZIPを持っていき、「作ったゲームを取り込む」で開きます

■ 作ったものが消えてしまう・見えなくなるとき
・ブラウザの「閲覧履歴データの削除」で「Cookie と他のサイトデータ」を消した → 消えます
・シークレット（InPrivate）ウィンドウで開いた → ウィンドウを閉じると消えます
・別のブラウザ（Chrome で作って Edge で開いた、など）・別のパソコンで開いた → 見えません（元のブラウザには残っています）
・パソコンの空き容量がほとんどない → ブラウザが古いデータを消すことがあります

■ スマホについて
このファイルはパソコン用です。スマホでは、ファイルから工房を開くことができません。

■ AIについて
工房の中でAIは動きません。「AIで作る」は、ChatGPT・Claude などに貼る依頼文を作り、返事を確かめて取り込む道具です。
依頼文には作品の内容が入ります。どのAIサービスを使うかは、そのサービスの規約を見て選んでください。

■ 作ったものの権利
・作ったゲームの権利は、作った人のものです
・工房の部品で作った絵や曲は、ゲームに使うのも売るのも自由です
・AIで作った絵や、素材サイト・購入した素材は、それぞれの規約に従います
・ほかの人の作品やキャラクター・名前をまねたゲームは作らないでください

■ そのほか
無料で、現状のまま提供します（MITライセンス・無保証）。
`;

await fs.rm(outDir, { recursive: true, force: true });
await fs.mkdir(outDir, { recursive: true });
const folder = `RPGシステム工房-${version || "file"}`;
const enc = new TextEncoder();
// The guide in UTF-8 with a BOM, so Windows Notepad shows it correctly on any version.
const guideBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...enc.encode(guide.replace(/\n/g, "\r\n"))]);
const htmlBytes = enc.encode(html);
await fs.mkdir(path.join(outDir, folder), { recursive: true });
await fs.writeFile(path.join(outDir, folder, "RPGシステム工房.html"), htmlBytes);
await fs.writeFile(path.join(outDir, folder, "はじめにお読みください.txt"), guideBytes);
const zip = deflateZip([
  { name: `${folder}/RPGシステム工房.html`, data: htmlBytes },
  { name: `${folder}/はじめにお読みください.txt`, data: guideBytes },
]);
await fs.writeFile(path.join(outDir, `${folder}.zip`), zip);
console.log(`OK file: dist/file/${folder}.zip（HTML ${(htmlBytes.length / 1024 / 1024).toFixed(1)}MB・ZIP ${(zip.length / 1024 / 1024).toFixed(1)}MB）`);
