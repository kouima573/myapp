import { useEffect, useRef, useState } from "react";
import { AlertTriangle, HardDrive, X } from "lucide-react";
import { FILE_MODE } from "virtual:file-bundle";

/**
 * 作ったものの保存について（ブラウザ版）: どこに・いつ保存されるか、中断して再開したらどうなるか、消えてしまうのはどんなときか。
 * スタート画面・作品の欄（「保存について」）・ヘルプで同じ説明を出す。
 */

/** iPhone / iPad (any browser there uses Safari's engine and its storage rules). iPadOS reports itself as a Mac with touch. */
export function isAppleMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Whether the browser agreed to keep this site's data even when the device runs low on space (null = cannot tell). */
function usePersisted(): boolean | null {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null)); }, []);
  return persisted;
}

/** ファイル版（ダブルクリックで開く工房）の場合 */
const WHEN_LOST_FILE: Array<[string, string]> = [
  ["ブラウザの「閲覧履歴データの削除」で「Cookie と他のサイトデータ」を消した", "消えます"],
  ["シークレット（InPrivate）ウィンドウで開いた", "ウィンドウを閉じると消えます"],
  ["別のブラウザ（Chrome で作って Edge で開いた、など）・別のパソコンで開いた", "見えません（元のブラウザには残っています）。ZIPで持っていけば続きができます"],
  ["パソコンの空き容量がほとんどない", "ブラウザが古いデータを消すことがあります"],
];

const WHEN_LOST: Array<[string, string]> = [
  ["ブラウザの「閲覧履歴・サイトデータを消去」をした", "消えます"],
  ["シークレット（プライベート）モードで作った", "ウィンドウを閉じると消えます"],
  ["別のブラウザ・別のパソコンやスマホで開いた", "見えません（元のブラウザには残っています）。ZIPで持っていけば続きができます"],
  ["端末の空き容量がほとんどない", "ブラウザが古いデータを消すことがあります"],
  ["iPhone・iPad の Safari で、しばらく（目安7日）この工房を開かなかった", "Safari の決まりで、消えることがあります（ホーム画面に入れた工房なら、消えない見込みだと Apple は説明しています）"],
];

export function IosNote() {
  const home = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return home
    ? <p className="save-info-ios is-ok"><span><b>ホーム画面に入れた工房で使っています。</b>Safari で開くより消えにくい保存場所です。それでも、区切りのいい所で「ZIPに書き出す」で残しておくと安心です。</span></p>
    : <p className="save-info-ios"><AlertTriangle size={14} /> <span><b>iPhone・iPad をお使いの方へ</b>: Safari で開いて使うと、この工房をしばらく（目安7日）開かないうちに、作ったものが消えることがあります。<b>ホーム画面に追加して使う</b>のがおすすめです。区切りのいい所で「ZIPに書き出す」で残してください。</span></p>;
}

export default function SaveInfo({ compact = false }: { compact?: boolean }) {
  const persisted = usePersisted();
  const apple = isAppleMobile();
  const table = <table className="save-info-table">
    <thead><tr><th>こんなとき</th><th>作ったものは</th></tr></thead>
    <tbody>{(FILE_MODE ? WHEN_LOST_FILE : WHEN_LOST).map(([when, what]) => <tr key={when}><td>{when}</td><td>{what}</td></tr>)}</tbody>
  </table>;
  return <div className="save-info">
    {apple && !FILE_MODE && <IosNote />}
    {FILE_MODE ? <ul>
      <li><b>保存ボタンはありません。</b>変えるたびに、すぐ自動で保存されます（画面の上に「保存済み」と出ます）。</li>
      <li><b>保存先は、このファイルを開いたブラウザの中</b>です。パソコンのフォルダには書かず、どこにも送られません。</li>
      <li><b>閉じても、電源を切っても大丈夫。</b>次にこのファイルを同じブラウザで開くと、続きから始まります。ファイルを別のフォルダに移しても、新しい版のファイルに替えても、同じブラウザなら作ったものはそのまま残ります。</li>
      <li><b>ブラウザの外に残すのは「ZIPに書き出す」だけ</b>です。区切りのいい所で書き出しておくと安心です。ほかのパソコンでは、このファイルとZIPを持っていき、「作ったゲームを取り込む」で開きます。</li>
      <li><b>このファイルはパソコン用</b>です（Chrome・Edge で動きを確かめています）。</li>
    </ul> : <ul>
      <li><b>保存ボタンはありません。</b>変えるたびに、すぐ自動で保存されます（画面の上に「保存済み」と出ます）。</li>
      <li><b>保存先は、この端末のブラウザの中</b>です。パソコンやスマホのフォルダには書かず、どこにも送られません。</li>
      <li><b>工房をこの端末に入れる（インストール）と</b>、次からはネットにつながなくても開けます。</li>
      <li><b>閉じても、電源を切っても大丈夫。</b>次に同じブラウザで開くと、最後の作品の続きから始まります。</li>
      <li><b>ブラウザの外に残すのは「ZIPに書き出す」だけ</b>です。区切りのいい所で書き出しておくと安心です。そのZIPは「作ったゲームを取り込む」で、ほかのブラウザ・パソコン・スマホでも開けます。</li>
      <li><b>スマホでも作れます。</b>画面が狭いので、マップを塗るような細かい作業はパソコンが向いています。スマホとパソコンの間はZIPで行き来します。</li>
    </ul>}
    {compact
      ? <details className="save-info-more"><summary>消えてしまうのは、どんなとき？</summary>{table}</details>
      : <><h3>消えてしまう・見えなくなるのは、こんなとき</h3>{table}</>}
    {!compact && <p className="muted small">工房は1日1回と、AIの返事を取り込む前に、自動で控えを残します（「保存履歴」から戻せます）。ただし控えも同じブラウザの中にあるので、ブラウザのデータごと消えると一緒に消えます。ZIPに書き出してから日がたつと、左下の作品の欄でお知らせします。</p>}
    {!compact && persisted !== null && <p className="muted small"><HardDrive size={12} /> このブラウザの状態: {persisted ? "空き容量が減っても消さないように設定されています" : "空き容量が減ると消されることがある設定です（ブラウザが決めます）"}</p>}
  </div>;
}

/** 「保存について」を開く小さな窓（作品の欄から）。 */
export function SaveInfoDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="conflict-dialog save-info-dialog" onCancel={e => { e.preventDefault(); onClose(); }} aria-labelledby="save-info-title">
    <h2 id="save-info-title"><HardDrive size={18} /> 作ったものの保存について</h2>
    <SaveInfo />
    <div className="dialog-actions"><button className="button primary" onClick={onClose}><X size={13} /> とじる</button></div>
  </dialog>;
}
