/** ファイル版（vite build --mode file）だけ中身が入る。ふだんは FILE_MODE = false・bundled = null。 */
declare module "virtual:file-bundle" {
  export const FILE_MODE: boolean;
  export const bundled: null | {
    /** 書き出し用エンジン（"../runtime/" と "../play/"）の index.html と game.js */
    engines: Record<string, Record<string, string>>;
    heroes: { manifest: unknown; files: Record<string, string> };
    /** 見本作のプロジェクトZIP（base64） */
    showcaseZip: string;
  };
}
