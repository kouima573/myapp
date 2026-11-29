/**
 * ブラウザ版のデータを守る: 作品はこのブラウザの中にしかないので、
 * - プロジェクトZIPに書き出した日を記録し（exportedAt）、しばらく書き出していなければ知らせる
 * - 大きな変更（AIの返事の取り込み・控えに戻す）の前と、1日に1回、自動で控え（snapshot）を残す
 */
import { download, projectZip } from "./browserExport";
import { listSnapshots, putProject, putSnapshot, type BrowserProject } from "./browserProjects";
import type { PreviewSource } from "./source";
import type { ProjectStore } from "./useProject";

/** Days without an export before the studio reminds the creator (when there are changes since). */
export const EXPORT_REMIND_DAYS = 3;

const previewProject = (store: ProjectStore): BrowserProject | null => store.source.kind === "preview" ? (store.source as PreviewSource).project : null;

/** Saves the open project as a project ZIP and records the date. Returns the file name and missing assets. */
export async function exportProjectZip(store: ProjectStore): Promise<{ name: string; missing: string[] }> {
  const project = previewProject(store);
  const id = project?.id ?? "sample";
  const { bytes, missing } = await projectZip(id, store.texts, project);
  download(`${id}.zip`, bytes);
  if (project) { project.exportedAt = new Date().toISOString(); await putProject(project, { touch: false }); }
  return { name: `${id}.zip`, missing };
}

/** Keeps an automatic copy of the texts as they are now (browser version only). Never throws. */
export async function snapshotNow(store: ProjectStore, label: string): Promise<void> {
  const project = previewProject(store);
  if (!project) return;
  try { await putSnapshot(project.id, label, store.texts); }
  catch (error) { store.log("warn", `控えを残せませんでした: ${error instanceof Error ? error.message : String(error)}`); }
}

/** One copy a day (when the project is opened and the newest copy is older than a day). */
export async function dailySnapshot(store: ProjectStore): Promise<void> {
  const project = previewProject(store);
  if (!project) return;
  try {
    const newest = (await listSnapshots(project.id))[0];
    if (!newest || Date.now() - Date.parse(newest.at) > 86_400_000) await putSnapshot(project.id, "毎日の控え（開いたとき）", store.texts);
  } catch { /* storage full or blocked: the export reminder still helps */ }
}

/** "今日" "昨日" "3日前" */
export function daysWords(iso: string, now = Date.now()): string {
  const days = Math.floor((new Date(now).setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? "今日" : days === 1 ? "昨日" : `${days}日前`;
}
