import { projectFromZip } from "./browserExport";
import { askPersistent, putProject } from "./browserProjects";

/** What the import accepts, in plain words (shown next to every 取り込む button). */
export const IMPORT_ACCEPTS = "工房で書き出したプロジェクトのZIP、または index.html の入った完成済みゲーム（HTML）のZIP";

/**
 * 作ったゲームを、このブラウザの作品として取り込む（ブラウザ版）。
 * 工房のプロジェクトZIP（project.json / experience.json）と、完成済みサイトのZIP（index.html）を受け付ける。
 * 上書きはしない: 同じIDの作品がすでにあれば、別のID（-2 など）で入る。
 */
export async function importGameZip(file: File): Promise<{ id: string; title: string }> {
  if (!/\.zip$/i.test(file.name) && file.type !== "application/zip" && file.type !== "application/x-zip-compressed") {
    throw new Error(`ZIPファイルではありません（${file.name}）。${IMPORT_ACCEPTS}を選んでください`);
  }
  const project = await projectFromZip(file);
  await putProject(project);
  void askPersistent();
  // the id written in the game itself; a different browser id means a game with that id was already here
  let ownId: string | undefined;
  try { ownId = (JSON.parse(project.texts["project.json"] ?? project.texts["experience.json"] ?? "{}") as { id?: string }).id; } catch { /* broken JSON: validate reports it */ }
  rememberImportNotice(ownId && ownId !== project.id
    ? `「${project.title}」を取り込みました。同じ作品がすでにこのブラウザにあるので、上書きせず別の作品（ID: ${project.id}）として入れました`
    : `「${project.title}」を取り込みました`);
  return { id: project.id, title: project.title };
}

const NOTICE_KEY = "rpg-studio:import-notice";
/** The page reloads to open the imported game; this carries the message across the reload (shown once in the log). */
function rememberImportNotice(text: string) { try { sessionStorage.setItem(NOTICE_KEY, text); } catch { /* private mode: no message */ } }
export function takeImportNotice(): string | null {
  try { const text = sessionStorage.getItem(NOTICE_KEY); if (text) sessionStorage.removeItem(NOTICE_KEY); return text; } catch { return null; }
}
