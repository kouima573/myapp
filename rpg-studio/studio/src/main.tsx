import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ErrorBoundary, { PageCrash } from "./components/ErrorBoundary";
import { detectSource } from "./lib/source";
import { LOCAL_TOKEN_META } from "../../packages/local-server/src/protocol";
import "./styles.css";

import { setCurrentProjectId } from "./lib/browserProjects";
import { openShowcaseProject, SHOWCASE_HASH } from "./lib/importGame";
import { OPEN_SECTION_KEY } from "./components/StartScreen";
import { startPwa } from "./lib/pwa";
import { FILE_MODE } from "virtual:file-bundle";

const localStudio = Boolean(document.querySelector(`meta[name="${LOCAL_TOKEN_META}"]`)?.getAttribute("content"));
// 工房をこの端末に入れる（公開サイトの工房だけ。sw.js は build-site が作る）
startPwa({ register: import.meta.env.PROD && !localStudio && !FILE_MODE });

// 公開サイトの「工房で中を見る」(studio/#showcase): 見本作をこのブラウザに入れて開く。
if (location.hash === SHOWCASE_HASH && !localStudio) {
  history.replaceState(null, "", location.pathname + location.search);
  openShowcaseProject().then(id => { try { sessionStorage.setItem(OPEN_SECTION_KEY, "map"); } catch { /* private mode */ } setCurrentProjectId(id); location.reload(); }, (error: unknown) => {
    window.alert(`見本作を開けませんでした:\n${error instanceof Error ? error.message : String(error)}`);
  });
}

createRoot(document.getElementById("root")!).render(<StrictMode><ErrorBoundary fallback={error => <PageCrash error={error} />}><App source={detectSource()} /></ErrorBoundary></StrictMode>);
