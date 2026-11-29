import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ErrorBoundary, { PageCrash } from "./components/ErrorBoundary";
import { detectSource } from "./lib/source";
import "./styles.css";

createRoot(document.getElementById("root")!).render(<StrictMode><ErrorBoundary fallback={error => <PageCrash error={error} />}><App source={detectSource()} /></ErrorBoundary></StrictMode>);
