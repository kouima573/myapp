import { useEffect, useRef, useState, type DragEvent } from "react";
import { AlertTriangle, Download, FolderOpen, HardDrive, Loader2, Upload } from "lucide-react";
import { exportAge, setCurrentProjectId } from "../lib/browserProjects";
import { dailySnapshot, daysWords, EXPORT_REMIND_DAYS, exportProjectZip } from "../lib/backup";
import { IMPORT_ACCEPTS, importGameZip } from "../lib/importGame";
import type { PreviewSource } from "../lib/source";
import type { ProjectStore } from "../lib/useProject";
import { isAppleMobile, SaveInfoDialog } from "./SaveInfo";
import { FILE_MODE } from "virtual:file-bundle";

/**
 * 作品の欄（ブラウザ版・サイドバーのいちばん下に常に出す）: 作ったゲームを取り込む／いまの作品をZIPに書き出す／作品の一覧。
 * ZIPをこの欄に落としても取り込める。取り込んだ作品は上書きせず別の作品として入り、そのまま開く。
 */
export default function ProjectDock({ store, source, onList }: { store: ProjectStore; source: PreviewSource; onList: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"" | "import" | "export">("");
  const [over, setOver] = useState(false);
  const [info, setInfo] = useState(false);
  const [exportedAt, setExportedAt] = useState(source.project?.exportedAt);
  const project = source.project;
  const age = project ? exportAge({ ...project, exportedAt }) : null;
  // remind when there are changes that exist only in this browser for a while
  const overdue = Boolean(age && age.changedSince && age.days >= (age.never ? 1 : EXPORT_REMIND_DAYS));
  useEffect(() => {
    void dailySnapshot(store);
    if (overdue && project) store.log("warn", `「${project.title}」は${age!.never ? "まだ一度も" : `${age!.days}日間`}ZIPに書き出していません。このブラウザのデータが消えると戻せないので、左下の「ZIPに書き出す」で手元に残してください`);
  }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const importFile = async (file: File) => {
    setBusy("import");
    try {
      const { id } = await importGameZip(file);
      setCurrentProjectId(id);
      location.reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      store.log("error", `取り込めませんでした: ${message}`);
      window.alert(`取り込めませんでした:\n${message}`);
      setBusy("");
    }
  };
  const exportZip = async () => {
    setBusy("export");
    try {
      const { name, missing } = await exportProjectZip(store);
      setExportedAt(source.project?.exportedAt);
      store.log(missing.length ? "warn" : "ok", missing.length ? `${name} を書き出しました。見つからない素材: ${missing.join(", ")}` : `${name} を書き出しました（ほかのブラウザ・PCでは「作ったゲームを取り込む」で開けます）`);
    } catch (error) {
      store.log("error", `書き出せませんでした: ${error instanceof Error ? error.message : String(error)}`);
    } finally { setBusy(""); }
  };
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  return <div className={`project-dock ${over ? "is-over" : ""}`}
    onDragOver={e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setOver(true); }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
    onDrop={e => { if (!hasFiles(e)) return; e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy) void importFile(f); }}>
    <div className="project-dock-head"><span className="side-heading">作品</span><b title={source.project ? `ID: ${source.project.id}` : undefined}>{source.project?.title ?? "見本（まだ保存していません）"}</b></div>
    <button className="button primary project-dock-import" disabled={!!busy} onClick={() => input.current?.click()} title={`${IMPORT_ACCEPTS}を、このブラウザの作品として取り込みます。ZIPをこの欄に落としても取り込めます。同じ作品があっても上書きせず、別の作品として入ります。`}>
      {busy === "import" ? <Loader2 size={13} className="spin" /> : <Upload size={13} />} {over ? "ここに落とすと取り込みます" : "作ったゲームを取り込む"}
    </button>
    <input ref={input} type="file" accept=".zip,application/zip" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importFile(f); }} />
    <div className="project-dock-row">
      <button className="button tiny" disabled={!!busy} onClick={() => void exportZip()} title="いま開いている作品を、データ一式のZIPとして保存します（ほかのブラウザ・PC・手元の工房で続きができます）">
        {busy === "export" ? <Loader2 size={12} className="spin" /> : <Download size={12} />} ZIPに書き出す
      </button>
      <button className="button tiny" onClick={onList} title="このブラウザに保存した作品の一覧・切り替え・新しく作る・公開準備"><FolderOpen size={12} /> 作品の一覧</button>
    </div>
    {project && <p className={`project-dock-note ${overdue ? "is-overdue" : "muted"}`} title="作品はこのブラウザの中に自動で保存されます。ブラウザのデータを消すと失われるので、ときどきZIPに書き出して手元に残してください">
      {overdue && <AlertTriangle size={11} />}{exportedAt ? `ZIPに書き出したのは${daysWords(exportedAt)}` : "まだZIPに書き出していません"}{age?.changedSince && exportedAt ? "（そのあと変更あり）" : ""}
    </p>}
    {project && isAppleMobile() && (age?.never || age?.changedSince) && <p className="project-dock-ios"><AlertTriangle size={11} /> iPhone・iPad では、しばらく開かないと消えることがあります。区切りでZIPに書き出してください</p>}
    <p className="project-dock-note muted">このブラウザに自動で保存（保存ボタンは不要）。ZIPはここに落としても取り込めます</p>
    <button className="link-button small project-dock-save" onClick={() => setInfo(true)}><HardDrive size={11} /> {FILE_MODE ? "保存について（中断・再開）" : "保存について（中断・再開・スマホ）"}</button>
    {info && <SaveInfoDialog onClose={() => setInfo(false)} />}
  </div>;
}
