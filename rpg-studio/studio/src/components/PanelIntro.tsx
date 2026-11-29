import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * 画面の見出しの下の説明: 最初は1行だけ見せ、「続きを読む」で全文。
 * 画面の上の案内（ScreenGuide）と説明が積み重なって、本題が下に押し出されないようにする。1行に収まる説明はそのまま。
 */
export default function PanelIntro({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 2);
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [open, children]);
  return <div className={`panel-intro ${open ? "is-open" : ""}`}>
    <p ref={ref} className="muted">{children}</p>
    {(long || open) && <button className="link-button" onClick={() => setOpen(v => !v)} aria-expanded={open}>{open ? "たたむ" : "続きを読む"}</button>}
  </div>;
}
