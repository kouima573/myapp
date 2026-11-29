import { useState } from "react";
import { CheckCircle2, Download, RefreshCw, Smartphone } from "lucide-react";
import { applyUpdate, promptInstall, usePwa } from "../lib/pwa";
import { isAppleMobile } from "./SaveInfo";
import { FILE_MODE } from "virtual:file-bundle";

/**
 * 「工房をこの端末に入れる」: パソコンやスマホにアプリのように入れて、ネットにつながなくても使えるようにする。
 * スタート画面のいちばん上と、ヘルプの「保存について」に出す。
 */
export default function InstallCard({ compact = false }: { compact?: boolean }) {
  const pwa = usePwa();
  const [asked, setAsked] = useState<"" | "yes" | "no">("");
  const apple = isAppleMobile();
  // ファイル版はもともと端末の中のファイルを開いて使うので、入れる必要がない
  if (FILE_MODE) return null;

  if (pwa.standalone) {
    return <section className="start-card install-card is-installed">
      <h2><CheckCircle2 size={18} /> この端末に入った工房です</h2>
      <p className="small">ネットにつながなくても開いて使えます。作ったものも、この端末の中に保存されます。{pwa.offlineReady ? "" : "（オフライン用の保存を準備しています）"}</p>
      {pwa.updateReady && <UpdateLine />}
    </section>;
  }

  return <section className="start-card install-card">
    <h2><Smartphone size={18} /> 工房をこの端末に入れる</h2>
    <p className="small">パソコンやスマホに、アプリのように入れて使えます。<b>一度入れると、次からはネットにつながなくても開けます。</b>作ったものも、端末の中に保存されます。</p>
    {pwa.canPrompt && <div className="row"><button className="button primary" onClick={() => void promptInstall().then(ok => setAsked(ok ? "yes" : "no"))}><Download size={14} /> この端末に入れる</button></div>}
    {asked === "yes" && <p className="small">入れました。ホーム画面やアプリの一覧の「RPG工房」から開けます。</p>}
    {!pwa.canPrompt && (apple
      ? <ol className="small install-steps">
          <li>画面の共有ボタン（四角から矢印が出たしるし）を押す</li>
          <li>「ホーム画面に追加」を選び、「追加」を押す</li>
          <li>ホーム画面にできた「RPG工房」から開く</li>
        </ol>
      : <ul className="small install-steps">
          <li><b>パソコン（Chrome・Edge）</b>: アドレスバーの右にあるインストールのしるし、またはメニューの「アプリ」→「このサイトをアプリとしてインストール」</li>
          <li><b>Android（Chrome）</b>: 右上のメニュー（︙）→「アプリをインストール」または「ホーム画面に追加」</li>
          <li><b>iPhone・iPad（Safari）</b>: 共有ボタン →「ホーム画面に追加」</li>
        </ul>)}
    {apple && <p className="small muted">{compact
      ? "Safari で作った作品は、ホーム画面の工房とは保存場所が別です。ZIPに書き出してから、ホーム画面の工房で取り込んでください。"
      : "Safari で作った作品は、ホーム画面に入れた工房からは見えません（保存場所が別になります）。先に「ZIPに書き出す」で残し、ホーム画面の工房で「作ったゲームを取り込む」から開いてください。"}</p>}
    {!compact && !apple && <p className="small muted">パソコンと Android では、ブラウザで作った作品がそのまま入れた工房に引き継がれます。入れられないブラウザ（Firefox など）では、ブックマークして使ってください。</p>}
    {pwa.supported && <p className="small muted install-status">{pwa.offlineReady ? <><CheckCircle2 size={12} /> この端末にオフライン用の保存ができています</> : "オフライン用の保存を準備しています…"}</p>}
    {pwa.updateReady && <UpdateLine />}
  </section>;
}

function UpdateLine() {
  return <p className="small install-update"><RefreshCw size={12} /> 工房の新しい版が届いています。<button className="link-button" onClick={() => void applyUpdate()}>いま切り替える</button>（作ったものはそのまま残ります）</p>;
}
