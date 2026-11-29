import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * 画面の一部で思わぬ問題が起きても、工房全体が真っ白にならないようにする受け皿。
 * 作ったものはこのブラウザに保存されたまま。ほかの画面へ移る・念のため書き出す・読み込み直す、を出す。
 */
export default class ErrorBoundary extends Component<{ children: ReactNode; fallback: (error: Error, reset: () => void) => ReactNode; onError?: (error: Error) => void }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
    this.props.onError?.(error);
  }
  reset = () => this.setState({ error: null });
  override render() { return this.state.error ? this.props.fallback(this.state.error, this.reset) : this.props.children; }
}

/** The whole-page fallback (when even the frame of the studio cannot be drawn). */
export function PageCrash({ error }: { error: Error }) {
  return <main className="splash error" role="alert" style={{ flexDirection: "column", gap: 12, padding: 24, textAlign: "center" }}>
    <b>工房を表示できませんでした</b>
    <span className="muted small">作ったものはこのブラウザに保存されたままです。読み込み直すと、たいていは元に戻ります。</span>
    <code className="small">{error.message}</code>
    <div className="row" style={{ justifyContent: "center" }}>
      <button className="button primary" onClick={() => location.reload()}>読み込み直す</button>
      <button className="button" onClick={() => { try { localStorage.removeItem("rpg-studio-browser-current"); } catch { /* ignore */ } location.reload(); }}>スタート画面から開き直す</button>
    </div>
  </main>;
}
