/**
 * ブラウザ版の工房: プロジェクトをこのブラウザ（IndexedDB）に保存する。
 * 1件 = { id, title, texts（RPGまたは独立作品のJSON・md・ts）, files（追加・取り込んだ画像や音）, updatedAt }。
 * 絵や音のうち見本から借りているものは保存せず、公開サイトに同梱の見本の素材を使う。
 */
export interface BrowserProject {
  id: string;
  title: string;
  /** "sample" = 見本から、"blank" = 新しいゲーム、"import" = ZIPから */
  origin: "sample" | "blank" | "import";
  texts: Record<string, string>;
  files: Record<string, Blob>;
  createdAt: string;
  updatedAt: string;
  /** When this project was last saved as a project ZIP (the only copy outside this browser). */
  exportedAt?: string;
}

/** 自動の控え: the project's texts at one moment (before an AI import, once a day…), kept in this browser. */
export interface BrowserSnapshot { id: string; projectId: string; at: string; label: string; texts: Record<string, string> }

const DB = "rpg-studio-browser", STORE = "projects", SNAPSHOTS = "snapshots", CURRENT_KEY = "rpg-studio-browser-current";
/** How many automatic copies each project keeps (the oldest are dropped). */
export const SNAPSHOT_LIMIT = 20;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("このブラウザでは保存領域（IndexedDB）が使えません")); return; }
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
      if (!req.result.objectStoreNames.contains(SNAPSHOTS)) req.result.createObjectStore(SNAPSHOTS, { keyPath: "id" }).createIndex("projectId", "projectId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("保存領域を開けません"));
  });
}
async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>, storeName = STORE): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(storeName, mode);
      const req = run(t.objectStore(storeName));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error ?? new Error("保存に失敗しました"));
      t.onabort = () => reject(t.error ?? new Error("保存が中断されました（空き容量が足りない可能性があります）"));
    });
  } finally { db.close(); }
}

export const listProjects = async (): Promise<BrowserProject[]> => ((await tx("readonly", s => s.getAll())) as BrowserProject[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
export const getProject = async (id: string): Promise<BrowserProject | undefined> => (await tx("readonly", s => s.get(id))) as BrowserProject | undefined;
/** Saves a project. `touch: false` keeps its updatedAt (for bookkeeping like exportedAt, not edits). */
export const putProject = async (p: BrowserProject, opts: { touch?: boolean } = {}): Promise<void> => { await tx("readwrite", s => s.put(opts.touch === false ? { ...p } : { ...p, updatedAt: new Date().toISOString() })); };
export const deleteProject = async (id: string): Promise<void> => {
  await tx("readwrite", s => s.delete(id));
  for (const snap of await listSnapshots(id).catch(() => [])) await tx("readwrite", s => s.delete(snap.id), SNAPSHOTS);
};

/* ---------------------------------------------------------- automatic copies (自動の控え) */
/** Newest first. */
export async function listSnapshots(projectId: string): Promise<BrowserSnapshot[]> {
  const all = (await tx("readonly", s => s.index("projectId").getAll(projectId), SNAPSHOTS)) as BrowserSnapshot[];
  return all.sort((a, b) => b.at.localeCompare(a.at));
}
/** Keeps a copy of the texts; the oldest copies beyond SNAPSHOT_LIMIT are removed. */
export async function putSnapshot(projectId: string, label: string, texts: Record<string, string>): Promise<BrowserSnapshot> {
  const at = new Date().toISOString();
  const snap: BrowserSnapshot = { id: `${projectId}@${at}`, projectId, at, label, texts: { ...texts } };
  await tx("readwrite", s => s.put(snap), SNAPSHOTS);
  const old = (await listSnapshots(projectId)).slice(SNAPSHOT_LIMIT);
  for (const o of old) await tx("readwrite", s => s.delete(o.id), SNAPSHOTS);
  return snap;
}
export const deleteSnapshot = async (id: string): Promise<void> => { await tx("readwrite", s => s.delete(id), SNAPSHOTS); };

/** Days since the project was last exported (or created, if never), and whether it changed since. */
export function exportAge(p: Pick<BrowserProject, "exportedAt" | "createdAt" | "updatedAt">, now = Date.now()): { days: number; changedSince: boolean; never: boolean } {
  const base = p.exportedAt ?? p.createdAt;
  return { days: Math.floor((now - Date.parse(base)) / 86_400_000), changedSince: !p.exportedAt || p.updatedAt > p.exportedAt, never: !p.exportedAt };
}

export function currentProjectId(): string | null { try { return localStorage.getItem(CURRENT_KEY); } catch { return null; } }
export function setCurrentProjectId(id: string | null) { try { if (id) localStorage.setItem(CURRENT_KEY, id); else localStorage.removeItem(CURRENT_KEY); } catch { /* private mode */ } }

/** A unique id like "my-game", "my-game-2" … */
export async function freeId(base: string): Promise<string> {
  const ids = new Set((await listProjects()).map(p => p.id));
  const clean = base.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "my-game";
  if (!ids.has(clean)) return clean;
  for (let i = 2; ; i++) if (!ids.has(`${clean}-${i}`)) return `${clean}-${i}`;
}

/** Asks the browser to keep the data (not to clear it when space runs low). Best effort. */
export async function askPersistent(): Promise<boolean> {
  try { return Boolean(await navigator.storage?.persist?.()); } catch { return false; }
}
