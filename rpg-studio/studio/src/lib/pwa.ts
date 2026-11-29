/**
 * 工房をこの端末に入れる（PWA）: 公開サイトの工房を、パソコンやスマホにアプリのように入れる。
 * 入れると、工房のファイル一式が端末に保存され（studio/sw.js が先に保存分を使う）、ネットにつながなくても開ける。
 * 作ったものは今までどおり端末のブラウザの保存場所（IndexedDB）に入る。
 *
 * - Chrome・Edge・Android: beforeinstallprompt を受け取り、「この端末に入れる」ボタンで出す
 * - iPhone・iPad: 共有 →「ホーム画面に追加」（ボタンでは出せないので手順を出す）
 * - sw.js は scripts/build-site.mjs が作る（公開サイトだけ）。手元の工房（pnpm studio）では登録しない
 */
import { useEffect, useState } from "react";

interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

export interface PwaState {
  /** Running as the installed app (from the home screen / app list). */
  standalone: boolean;
  /** The browser offers an install prompt (Chrome, Edge, Android). */
  canPrompt: boolean;
  /** The studio's files are saved on this device: it opens without a network. */
  offlineReady: boolean;
  /** A newer studio has been downloaded and waits to be switched to. */
  updateReady: boolean;
  /** Offline saving is possible here at all (service workers on https / localhost). */
  supported: boolean;
}

let deferred: InstallPromptEvent | null = null;
let installedNow = false;
let state: PwaState = { standalone: false, canPrompt: false, offlineReady: false, updateReady: false, supported: false };
const listeners = new Set<(s: PwaState) => void>();
const set = (patch: Partial<PwaState>) => { state = { ...state, ...patch }; for (const l of listeners) l(state); };

const isStandalone = () => {
  try { return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true; } catch { return false; }
};

async function checkOffline() {
  try {
    const keys = await caches.keys();
    for (const key of keys.filter(k => k.startsWith("studio-"))) {
      if (await (await caches.open(key)).match(new URL("./index.html", location.href).href)) { set({ offlineReady: true }); return; }
    }
  } catch { /* caches unavailable (private mode…) */ }
}

/** Call once at startup (before React renders) so the install prompt is not missed. */
export function startPwa(options: { register: boolean }) {
  if (typeof window === "undefined") return;
  set({ standalone: isStandalone(), supported: "serviceWorker" in navigator && window.isSecureContext });
  window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); deferred = event as InstallPromptEvent; set({ canPrompt: true }); });
  window.addEventListener("appinstalled", () => { deferred = null; installedNow = true; set({ canPrompt: false }); });
  try { window.matchMedia("(display-mode: standalone)").addEventListener("change", () => set({ standalone: isStandalone() })); } catch { /* old browsers */ }
  if (!options.register || !state.supported) return;
  navigator.serviceWorker.register("./sw.js").then(reg => {
    const watch = (worker: ServiceWorker | null) => worker?.addEventListener("statechange", () => {
      if (worker.state === "installed") { if (navigator.serviceWorker.controller) set({ updateReady: true }); void checkOffline(); }
      if (worker.state === "activated") void checkOffline();
    });
    if (reg.waiting && navigator.serviceWorker.controller) set({ updateReady: true });
    watch(reg.installing);
    reg.addEventListener("updatefound", () => watch(reg.installing));
    void checkOffline();
  }).catch(() => { /* no sw.js here (development, local studio): the studio works as before */ });
}

export function usePwa(): PwaState {
  const [s, setS] = useState(state);
  useEffect(() => { listeners.add(setS); setS(state); return () => { listeners.delete(setS); }; }, []);
  return s;
}

/** Show the browser's install dialog. Returns true when the person accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const event = deferred;
  deferred = null; set({ canPrompt: false });
  await event.prompt();
  const choice = await event.userChoice.catch(() => ({ outcome: "dismissed" as const }));
  return choice.outcome === "accepted" || installedNow;
}

/** Switch to the newer studio that has been downloaded (reloads the page). */
export async function applyUpdate() {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg?.waiting) { location.reload(); return; }
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  reg.waiting.postMessage("skipWaiting");
}
