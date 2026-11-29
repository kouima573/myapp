// Builds the public website (Cloudflare Pages etc.): the studio in browser mode (projects saved in the browser)
// the sample games and the showcase (lock-on the ripper: playable at lockon/, its project ZIP at samples/ for the studio). Output: dist/site/. Run with `pnpm build:site`; deploy with `pnpm deploy:site`.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist", "site");
await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
// 公開中の版を確かめられるように、トップに版とビルド日時を出す（README の見出しの版）。
const readme = await fs.readFile(path.join(root, "README.md"), "utf8");
const siteVersion = readme.match(/^# .*?(v\d+(?:\.\d+)+)/m)?.[1] ?? "";
const builtAt = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const copy = async (from, to) => fs.cp(path.join(root, from), path.join(out, to), { recursive: true });
await copy("dist/studio", "studio");
await copy("dist/game/sample-rpg", "play");
await copy("dist/game/genre-gallery", "gallery");
await copy("dist/game/lock-on-the-ripper", "lockon");
await copy("dist/samples", "samples");
await copy("dist/runtime", "runtime");

// 工房をこの端末に入れる（PWA）: 工房と、書き出しに使うゲームエンジン（runtime）の全ファイルを端末に保存する sw.js。
// 端末の保存分を先に使う（ネットにつながなくても開ける）。新しい版は裏で保存し、工房をすべて閉じて開き直すと切り替わる。
{
  const { createHash } = await import("node:crypto");
  const list = async (dir, prefix) => {
    const outFiles = [];
    const walkDir = async d => { for (const e of await fs.readdir(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) await walkDir(p); else outFiles.push(p); } };
    await walkDir(dir);
    return outFiles.sort().map(p => ({ file: p, url: prefix + path.relative(dir, p).split(path.sep).join("/") }));
  };
  const files = [...await list(path.join(out, "studio"), "./"), ...await list(path.join(out, "runtime"), "../runtime/")].filter(f => f.url !== "./sw.js");
  const hash = createHash("sha256");
  for (const f of files) { hash.update(f.url); hash.update(await fs.readFile(f.file)); }
  const urls = files.map(f => f.url).map(u => (u === "./index.html" ? "./" : u));
  if (!urls.includes("./index.html")) urls.push("./index.html");
  await fs.writeFile(path.join(out, "studio", "sw.js"), `// 自動生成（scripts/build-site.mjs）。工房をこの端末に入れて、ネットにつながなくても使えるようにする。
// 端末に保存した分を先に使う。新しい版は裏で保存し、工房をすべて閉じて開き直すと（または「いま切り替える」で）切り替わる。
const CACHE = "studio-${hash.digest("hex").slice(0, 12)}";
const FILES = ${JSON.stringify(urls)};
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("studio-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // the studio's own pages always open from the device
    if (req.mode === "navigate" && url.pathname.startsWith(new URL("./", self.registration.scope).pathname)) {
      const page = await cache.match(new URL("./index.html", self.registration.scope).href);
      if (page) return page;
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      // keep what the studio fetched later too (the showcase ZIP…), so it also opens offline next time
      if (res.ok && res.type === "basic") cache.put(req, res.clone());
      return res;
    } catch { return Response.error(); }
  })());
});
`);
}
await fs.copyFile(path.join(root, "studio", "public", "favicon.svg"), path.join(out, "favicon.svg")).catch(() => {});

// 共有したとき（note・X など）に出る絵と説明。og:image は絶対URLが要るので、公開先のURLを SITE_URL で渡す（既定は Cloudflare Pages の名前）。
const siteUrl = (process.env.SITE_URL || "https://rpg-studio.pages.dev").replace(/\/+$/, "");
const SITE_DESC = "思いついたゲームを、ブラウザだけで形にする工房。無料。パソコンやスマホに入れれば、ネットにつながなくても使えます。発想を書くと使える部品が見つかり、ChatGPT・Claude などに頼む文も作れます。作ったものは端末の中に保存され、遊べる形で書き出せます。";
const LOCKON_DESC = "1888年、霧雨の廃駅で起きた殺人を、夜明けまでに解く推理ゲーム。証拠を集め、証言を崩し、真実を誰に渡すかを選ぶ（10の結末）。ブラウザでそのまま遊べます。RPGシステム工房だけで作った見本作です。";
const ogTags = (title, pagePath, desc = SITE_DESC, image = "og.jpg") => `<meta name="description" content="${desc}">
<meta property="og:type" content="website"><meta property="og:site_name" content="RPGシステム工房"><meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}"><meta property="og:url" content="${siteUrl}${pagePath}"><meta property="og:image" content="${siteUrl}/${image}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${desc}"><meta name="twitter:image" content="${siteUrl}/${image}">`;
for (const f of await fs.readdir(path.join(root, "site")).catch(() => [])) await fs.copyFile(path.join(root, "site", f), path.join(out, f));
// the studio and the sample games get the same share card
for (const [dir, title, desc, image] of [["studio", "RPGシステム工房（ブラウザ版）"], ["play", "森境の小さな冒険 — RPGシステム工房の見本"], ["gallery", "ジャンルの回廊 — RPGシステム工房の見本"],
  ["lockon", "lock-on the ripper — 霧の廃駅の推理ゲーム（RPGシステム工房の見本作）", LOCKON_DESC, "og-lockon.jpg"]]) {
  const file = path.join(out, dir, "index.html");
  const html = await fs.readFile(file, "utf8").catch(() => null);
  if (html && !html.includes("og:title")) await fs.writeFile(file, html.replace("</head>", `${ogTags(title, `/${dir}/`, desc, image)}\n</head>`));
}

const pageStyle = `:root{color-scheme:dark;--bg:#111511;--card:#192019;--line:#2c362c;--text:#e8eee6;--muted:#a9b5a6;--accent:#f0b450}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.8 system-ui,"Hiragino Sans","Yu Gothic UI","Noto Sans JP",sans-serif}
main{max-width:920px;margin:0 auto;padding:40px 16px 56px}h1{font-size:32px;line-height:1.3;margin:0 0 6px}h2{font-size:21px;margin:44px 0 10px}h3{font-size:17px;margin:0 0 4px;color:var(--accent)}
p,li{color:var(--muted)}a{color:var(--accent)}.lead{font-size:20px;color:var(--text);margin:6px 0 10px}
.brand{display:flex;align-items:center;gap:12px}.brand img{width:44px;height:44px}
.cta{display:flex;flex-wrap:wrap;gap:12px;margin:22px 0 26px}.cta a{display:inline-block;padding:11px 20px;border-radius:10px;text-decoration:none;font-weight:700;border:1px solid var(--accent)}
.cta .go{background:var(--accent);color:#1b1608}.cta .sub{color:var(--accent)}
.shot{width:100%;height:auto;border-radius:12px;border:1px solid var(--line);display:block}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;margin:14px 0}
.grid.two{grid-template-columns:repeat(auto-fit,minmax(340px,1fr))}@media(max-width:420px){.grid.two{grid-template-columns:1fr}}
.card{padding:18px;border:1px solid var(--line);border-radius:12px;background:var(--card)}.card p{margin:4px 0 0;font-size:15px}
a.card{display:block;text-decoration:none;color:var(--text)}a.card:hover{border-color:var(--accent)}
ol.steps{padding-left:1.4em}ol.steps li{margin:6px 0}
.showcase{margin:8px 0 34px}.showcase h2{margin-top:20px}.showcase .shot{margin:10px 0}
.note{border-left:3px solid var(--accent);padding:4px 14px;margin:14px 0;background:var(--card);border-radius:0 8px 8px 0}
figure{margin:16px 0}table.facts{width:100%;border-collapse:collapse;margin:8px 0 12px;font-size:15px}table.facts th,table.facts td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top;color:var(--muted)}table.facts th{color:var(--text)}figcaption{color:var(--muted);font-size:14px;margin-top:6px}
footer{margin-top:48px;padding-top:16px;border-top:1px solid var(--line);font-size:14px;color:var(--muted)}footer a{margin-right:14px}`;

await fs.writeFile(path.join(out, "index.html"), `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RPGシステム工房 — 思いついたゲームを、ブラウザだけで形にする</title><link rel="icon" href="favicon.svg">
${ogTags("RPGシステム工房 — 思いついたゲームを、ブラウザだけで形にする", "/")}
<style>${pageStyle}</style></head><body><main>
<div class="brand"><img src="favicon.svg" alt=""><h1>RPGシステム工房</h1></div>
<p class="lead">思いついたゲームを、ブラウザだけで形にする工房。</p>
<p>無料。マップを塗って人を置き、会話や戦闘、育成のしかけまで作れます。ChatGPT・Claude などのAIに頼む文も工房が作り、返事は工房が確かめてから取り込みます。作ったものは端末の中に保存され、遊べる形で書き出せます。</p>
<div class="cta"><a class="go" href="./studio/">工房を開く</a><a class="sub" href="./lockon/">見本作を遊ぶ</a></div>
<div class="note"><p><b>パソコンやスマホに入れて使えます。</b>工房を開いて「この端末に入れる」を押すと（iPhone・iPad は共有ボタン →「ホーム画面に追加」）、アプリのように入ります。次からはネットにつながなくても開けます。<a href="#install">入れ方</a></p></div>

<section class="showcase">
<h2>見本作: lock-on the ripper</h2>
<a href="./lockon/"><img class="shot" src="shot-lockon.jpg" alt="タイトルの絵: 霧雨の廃駅。濡れた線路と止まった懐中時計、駅舎の前に並ぶ人影" width="1440" height="1008"></a>
<p>1888年10月、霧雨の夜。廃駅ブラックベルで、会合の中心人物が線路脇で見つかった。ヤードの応援が着くのは夜明け——警部アーサーとして駅舎・地下・旧市街を調べ、証言を崩し、真実を誰に渡すかを選ぶ推理ゲームです。</p>
<div class="grid">
<div class="card"><h3>調べる・聞く・急ぐ</h3><p>調べるたびに時計が進み、毎時の鐘が鳴る。夜明けまでに、どこを調べるかを選ぶ。</p></div>
<div class="card"><h3>見られている</h3><p>核心に近づくほど「ロックオン」が上がる。地下には霧の影。大事な物は、信頼できる人に預けること。</p></div>
<div class="card"><h3>崩して、選ぶ</h3><p>証拠を突きつけて証言を崩す推理対決が2回。集めたものと選んだ道で、10の結末に分かれる。</p></div>
</div>
<div class="grid two">
<figure><img class="shot" src="shot-lockon-play.jpg" alt="ゲームの画面: 夜の駅舎とホーム。雨の降る線路の先に、明かりのともった古い客車" width="1441" height="1011" loading="lazy"><figcaption>ランタンの届く所しか見えない夜。雨は屋外にだけ降り、時刻とともに空の色が変わる。</figcaption></figure>
<figure><img class="shot" src="shot-lockon-debate.jpg" alt="推理対決の画面: ヴィクターの証言の一覧、その顔、手元の証拠の一覧と「崩れた！」の文字" width="1441" height="1011" loading="lazy"><figcaption>推理対決: 証言に矛盾する証拠を突きつける。崩れると、相手の顔色が変わる。</figcaption></figure>
</div>
<p>この作品は、工房の機能だけで作りました（3枚のマップ、明かりと闇・雨と霧、時計と夜明け、カメラの演出、推理対決、10の結末、自動プレイテスト5本）。遊んだあとで「工房で中を見る」と、どこがどう作ってあるかをそのまま開けます。</p>
<div class="cta"><a class="go" href="./lockon/">遊ぶ（30分〜1時間ほど）</a><a class="sub" href="./studio/#showcase">工房で中を見る</a></div>
</section>

<figure><img class="shot" src="shot-map.jpg" alt="工房のマップの画面。村のマップに人物や出入口が置かれている" width="1440" height="900" loading="lazy"><figcaption>マップを塗って、人や宝箱を置く。置いた場所からすぐ遊べます。</figcaption></figure>

<h2>できること</h2>
<div class="grid two">
<div class="card"><h3>発想から始める</h3><p>「夜だけ開く郵便局」のように書くと、使える部品（お使い・時間・推理…）が見つかり、マップに置いてすぐ試せます。</p></div>
<div class="card"><h3>AIと作る</h3><p>ルールやスキルボード、敵や会話まで、ChatGPT・Claude などに頼む文を工房が作ります。返事を貼ると、形の確認と自動テストをしてから取り込みます。</p></div>
<div class="card"><h3>絵と音</h3><p>キャラクター・敵・タイル・戦闘背景・曲を、部品や場面を選んで作れます。どの素材をどこで使っているか、売ってよいかも一覧で分かります。</p></div>
<div class="card"><h3>遊べる形で公開</h3><p>できたゲームは、ブラウザで遊べるZIPに書き出せます。itch.io などに載せる手順も工房が案内します。</p></div>
</div>
<figure><img class="shot" src="shot-ai.jpg" alt="スキルボードの画面で、AIの返事を確かめた結果が出ている" width="1440" height="900" loading="lazy"><figcaption>AIの返事を貼ると、工房が確かめてから取り込みます。1回の「元に戻す」で、取り込む前に戻れます。</figcaption></figure>
<div class="note"><p>工房の中でAIは動きません。依頼文を自分で ChatGPT・Claude などに貼って使います。工房から外のサービスには何も送りません。</p></div>

<h2 id="install">この端末に入れて使う</h2>
<p>工房は、パソコンやスマホにアプリのように入れられます。入れるときに一度だけネットにつなげば、<b>次からはネットにつながなくても開けます</b>。作ったものも端末の中に保存されます。</p>
<table class="facts"><thead><tr><th>端末</th><th>入れ方</th></tr></thead><tbody>
<tr><td>パソコン（Chrome・Edge）</td><td>工房を開き、上の「この端末に入れる」を押す（アドレスバーの右のインストールのしるしからも入れられます）</td></tr>
<tr><td>Android（Chrome）</td><td>工房を開き、「この端末に入れる」を押す（メニュー →「アプリをインストール」からも）</td></tr>
<tr><td>iPhone・iPad（Safari）</td><td>工房を開き、共有ボタン →「ホーム画面に追加」→「追加」</td></tr>
</tbody></table>
<p>入れたあとは、デスクトップやアプリの一覧、ホーム画面の「RPG工房」から開きます。新しい版が出たときは、ネットにつながったときに裏で受け取り、次に開いたときに切り替わります。</p>

<h2>はじめ方</h2>
<ol class="steps">
<li>「<a href="./studio/">工房を開く</a>」を押す（パソコンのブラウザがおすすめです）。続けて使うなら「この端末に入れる」を押しておく</li>
<li>作りたいゲームをひとことで書いて「この発想で作りはじめる」を押す</li>
<li>「はじめての5分」の手順どおりに進めると、話しかけられる人がいる1場面が遊べます</li>
</ol>
<figure><img class="shot" src="shot-idea.jpg" alt="発想ノートの画面。書いた発想に使える部品が右に並んでいる" width="1440" height="900" loading="lazy"><figcaption>発想ノートに書いた言葉から、使える部品やジャンルの作り方が見つかります。</figcaption></figure>

<h2>見本</h2>
<div class="grid">
<a class="card" href="./lockon/"><h3>lock-on the ripper</h3><p>霧の廃駅を夜明けまでに調べる推理ゲーム。明かりと闇、時計、推理対決、10の結末。工房だけで作った見本作です。</p></a>
<a class="card" href="./play/"><h3>森境の小さな冒険</h3><p>工房で作った見本のRPG。種族選び・会話・戦闘・調べる／押すなどの動作・スクリプトが入っています。</p></a>
<a class="card" href="./gallery/"><h3>ジャンルの回廊</h3><p>ノベル・パズル・リズム・推理など、26種類の遊び方を1つの回廊で試せる見本です。</p></a>
</div>

<h2>作ったものの保存について</h2>
<ul>
<li><b>保存ボタンはありません。</b>変えるたびに、すぐ自動で保存されます。</li>
<li><b>保存先は、その端末のブラウザの中</b>です。パソコンやスマホのフォルダには書かず、工房の運営側にも送られません。</li>
<li><b>工房をこの端末に入れると</b>、次からはネットにつながなくても開けます。</li>
<li><b>閉じても、電源を切っても大丈夫。</b>次に同じブラウザで開くと、続きから始まります。</li>
<li><b>ブラウザの外に残すのは「ZIPに書き出す」だけ</b>です。区切りのいい所で書き出しておくと安心です。ZIPは、ほかのブラウザ・パソコン・スマホで「作ったゲームを取り込む」から開けます。</li>
<li><b>スマホでも作れます。</b>画面が狭いので、細かい作業はパソコンが向いています。</li>
</ul>
<p>消えてしまう・見えなくなるのは、こんなときです。</p>
<table class="facts"><thead><tr><th>こんなとき</th><th>作ったものは</th></tr></thead><tbody>
<tr><td>ブラウザの「閲覧履歴・サイトデータを消去」をした</td><td>消えます</td></tr>
<tr><td>シークレット（プライベート）モードで作った</td><td>ウィンドウを閉じると消えます</td></tr>
<tr><td>別のブラウザ・別のパソコンやスマホで開いた</td><td>見えません（元のブラウザには残っています）。ZIPで持っていけば続きができます</td></tr>
<tr><td>端末の空き容量がほとんどない</td><td>ブラウザが古いデータを消すことがあります</td></tr>
<tr><td>iPhone・iPad の Safari で、しばらく（目安7日）工房を開かなかった</td><td>Safari の決まりで、消えることがあります（ホーム画面に入れた工房なら、消えない見込みだと Apple は説明しています）</td></tr>
</tbody></table>
<p>詳しくは「<a href="./about.html">使い方の約束</a>」（データの扱い・AI・作ったものの権利・推奨環境）をご覧ください。</p>
<footer><a href="./about.html">使い方の約束</a><a href="./studio/">工房を開く</a><span id="site-version">版: ${siteVersion || "（不明）"}　ビルド: ${builtAt}（日本時間）</span></footer>
</main></body></html>
`);

await fs.writeFile(path.join(out, "about.html"), `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>使い方の約束 — RPGシステム工房</title><link rel="icon" href="favicon.svg">
${ogTags("使い方の約束 — RPGシステム工房", "/about.html")}
<style>${pageStyle}</style></head><body><main>
<p><a href="./">← RPGシステム工房</a></p>
<h1>使い方の約束</h1>
<p>RPGシステム工房を安心して使っていただくための説明です。</p>

<h2>データの扱い</h2>
<ul>
<li>作ったゲームのデータ（文章・絵・音）は、使っているブラウザの保存領域（IndexedDB）に保存されます。工房の運営側のサーバーへ送る仕組みはありません。</li>
<li>工房は、パソコンやスマホにアプリのように入れられます（工房の「この端末に入れる」、iPhone・iPad は共有ボタン →「ホーム画面に追加」）。入れると工房のファイル一式が端末に保存され、次からはネットにつながなくても開けます。新しい版は、ネットにつながったときに受け取ります。</li>
<li>iPhone・iPad では、ホーム画面に入れた工房と Safari で開いた工房は、保存場所が別です。Safari で作った作品は、ZIPに書き出してから、ホーム画面の工房で取り込んでください。</li>
<li>工房のページは、外部のサービスに接続しません。素材サイトや音楽AIなどのリンクを自分で開いたときだけ、そのサイトに移ります。</li>
<li>工房のページにアクセス解析の仕組みは入れていません。配信元（Cloudflare Pages）には、一般的なアクセスの記録が残ります。</li>
<li>保存はこの端末・このブラウザだけです。ほかのブラウザやパソコンで続けるときは「ZIPに書き出す」で持っていき、「作ったゲームを取り込む」で開きます。ブラウザのデータを消すと作品も消えるので、大事な作品はZIPで手元に残してください。</li>
<li>保存ボタンはありません。変えるたびに自動で保存され、閉じても電源を切っても、次に同じブラウザで開けば続きから始まります。</li>
<li>パソコンやスマホのフォルダには書きません。ブラウザの外に残す方法は「ZIPに書き出す」だけです。</li>
<li>作ったものが消えるのは、ブラウザの「閲覧履歴・サイトデータを消去」をしたとき、シークレット（プライベート）モードのウィンドウを閉じたとき、端末の空き容量がほとんどなくブラウザが消したときです。iPhone・iPad の Safari では、Safari の決まりで、しばらく（目安7日）工房を開かないと消えることがあります（ホーム画面に入れた工房なら、消えない見込みだと Apple は説明しています）。</li>
<li>工房は1日1回と、AIの返事を取り込む前に、自動で控えを残します。ただし控えも同じブラウザの中にあるので、ブラウザのデータごと消えると一緒に消えます。</li>
<li>遊ぶ側のゲームのセーブも、遊んだブラウザの中に保存されます。</li>
</ul>

<h2>AIについて</h2>
<ul>
<li>工房の中でAIは動きません。「AIで作る」「チャットで作る」は、AIに貼る依頼文を作り、返ってきた答えを確かめて取り込む道具です。</li>
<li>依頼文には、作品の内容（発想ノートや今のデータ）が入ります。どのAIサービスに貼るかはご自身で選び、そのサービスの規約に従ってください。</li>
<li>取り込む前に、工房が形の確認と自動テストをします。取り込んだあとも「元に戻す」で取り込む前に戻せます。</li>
</ul>

<h2>作ったものの権利</h2>
<ul>
<li>作ったゲームの権利は、作った人のものです。</li>
<li>工房の部品で作った絵や曲（キャラクター作り・敵作り・タイル作り・おまかせ作曲など）は、ゲームに使うのも、売るのも自由です。</li>
<li>AIで作った絵や、素材サイト・購入した素材は、それぞれの規約に従います。工房は「売ってよいか」を確かめて記録する手助けをしますが、最終的な判断はご自身でお願いします。</li>
<li>書き出したゲームのクレジットには、工房のライセンス表示（MITライセンス）が入ります。</li>
<li>ほかの人の作品やキャラクター・名前をまねたゲームは作らないでください。権利を侵害するおそれがあります。</li>
</ul>

<h2>推奨環境</h2>
<ul>
<li>パソコンの Chrome・Edge（最新版）で動作を確かめています。Safari・Firefox でも動く作りですが、うまく動かないときはお知らせください。</li>
<li>スマホ・タブレットでも開いて、作って、試遊できます。画面が小さいので、マップを塗るような細かい作業はパソコンが向いています。スマホとパソコンの間は、ZIPに書き出して行き来します。</li>
</ul>

<h2>そのほか</h2>
<ul>
<li>工房は無料で、現状のまま提供します（MITライセンス・無保証）。</li>
<li>感想や不具合は、紹介記事（note）のコメントでお知らせください。</li>
</ul>
<footer><a href="./">トップへ</a><a href="./studio/">工房を開く</a><span>版: ${siteVersion || "（不明）"}　ビルド: ${builtAt}（日本時間）</span></footer>
</main></body></html>
`);
await fs.writeFile(path.join(out, "_headers"), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
/
  Cache-Control: no-cache
/*/sw.js
  Cache-Control: no-cache
`);
let files = 0, bytes = 0;
const walk = async dir => { for (const e of await fs.readdir(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) await walk(p); else { files++; bytes += (await fs.stat(p)).size; } } };
await walk(out);
console.log(`OK site: ${path.relative(root, out)}（${files}ファイル、${(bytes / 1024 / 1024).toFixed(1)}MB）`);
