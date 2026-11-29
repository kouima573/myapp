/**
 * Genre module: deduction (mystery, courtroom-style debate, interrogation, "who is lying").
 * Evidence comes from the RPG (show it only once a clue set / flag / item is collected), so exploring the world IS
 * the investigation. Present evidence against the statement it contradicts, then name the answer.
 */
import { z } from "zod";
import { ConditionSchema, IdSchema } from "../../schema/src/formats";
import { defineSystem, evaluate, interpolate, type SystemContext } from "../../engine/src/index";
import { finish, issues, OutcomeArgs } from "./common";
import { asRecord, backdrop, button, h } from "./ui";

export const DeduceArgsSchema = z.object({
  title: z.string().default("推理"),
  intro: z.string().default(""),
  evidence: z.array(z.object({ id: IdSchema, label: z.string().min(1), text: z.string().default(""), when: ConditionSchema.optional() }).strict()).min(1),
  statements: z.array(z.object({
    speaker: z.string().default(""),
    /** Face shown beside the speaker's lines (a portrait asset: one row of expressions) and which expression. */
    portrait: IdSchema.optional(),
    face: z.number().int().min(0).default(0),
    /** Expression after the statement is broken (e.g. surprise). */
    brokenFace: z.number().int().min(0).optional(),
    text: z.string().min(1),
    /** The evidence that breaks this statement (statements without it are true). */
    contradiction: IdSchema.optional(),
    /** Reply when the player asks about it. */
    press: z.string().default(""),
    /** Line after it is broken. */
    broken: z.string().default("……！"),
  }).strict()).default([]),
  /** Final question after every contradiction is found (optional). */
  question: z.object({ prompt: z.string().min(1), options: z.array(z.object({ id: IdSchema, label: z.string().min(1) }).strict()).min(2), answer: IdSchema }).strict().optional(),
  /** Wrong answers allowed. */
  lives: z.number().int().min(1).max(10).default(3),
  ...OutcomeArgs,
}).strict();
export type DeduceArgs = z.infer<typeof DeduceArgsSchema>;

export interface DeduceData { args: DeduceArgs; phase: "statements" | "question"; cursor: number; evidence: number; broken: number[]; lives: number; message: string; speaker: string; hit?: "broken" | "miss" | null; face?: { portrait: string; index: number } | null }

export function checkDeduce(args: DeduceArgs): string[] {
  const ids = new Set(args.evidence.map(e => e.id));
  const out: string[] = [];
  args.statements.forEach((s, i) => { if (s.contradiction && !ids.has(s.contradiction)) out.push(`statements[${i}].contradiction: 証拠 '${s.contradiction}' がありません`); });
  if (args.question && !args.question.options.some(o => o.id === args.question!.answer)) out.push(`question.answer: 選択肢に '${args.question.answer}' がありません`);
  if (!args.statements.some(s => s.contradiction) && !args.question) out.push("矛盾（contradiction）のある証言か、question のどちらかが必要です");
  return out;
}

const shown = (ctx: SystemContext, d: DeduceData) => d.args.evidence.filter(e => evaluate(e.when, ctx.state, { content: ctx.content }));
const remaining = (d: DeduceData) => d.args.statements.map((s, i) => (s.contradiction && !d.broken.includes(i) ? i : -1)).filter(i => i >= 0);

/** Present evidence against a statement, or answer the question. Exported for tests. */
export function deduceAct(ctx: SystemContext, d: DeduceData, act: { present?: string; press?: boolean; answer?: string }): DeduceData {
  const text = (s: string) => interpolate(s, ctx.state, { content: ctx.content });
  if (d.phase === "question" && act.answer) {
    if (act.answer === d.args.question!.answer) return { ...d, message: "solved" };
    return { ...d, lives: d.lives - 1, message: "……違う。もう一度考えよう。", speaker: "", hit: "miss", face: null };
  }
  const st = d.args.statements[d.cursor];
  if (!st) return d;
  const face = (index: number) => (st.portrait ? { portrait: st.portrait, index } : null);
  if (act.press) return { ...d, message: text(st.press || "……それ以上は答えてくれない。"), speaker: st.speaker, hit: null, face: face(st.face) };
  if (act.present) {
    if (!shown(ctx, d).some(e => e.id === act.present)) return d;
    // Already broken: no penalty (a second press of the key should not cost a life).
    if (d.broken.includes(d.cursor)) return { ...d, message: "この証言は、もう崩した。ほかの証言を選ぼう。", speaker: "", hit: null, face: null };
    if (st.contradiction === act.present) {
      const broken = [...d.broken, d.cursor];
      const left = remaining({ ...d, broken });
      // move on to the next statement still standing
      const cursor = left.find(i => i > d.cursor) ?? left[0] ?? d.cursor;
      const next: DeduceData = { ...d, broken, cursor, message: text(st.broken), speaker: st.speaker, hit: "broken", face: face(st.brokenFace ?? st.face) };
      if (left.length) return next;
      return d.args.question ? { ...next, phase: "question", cursor: 0 } : { ...next, message: "solved" };
    }
    return { ...d, lives: d.lives - 1, message: "その証拠では崩せない……", speaker: "", hit: "miss", face: null };
  }
  return d;
}

export default defineSystem({
  id: "deduce",
  scenes: {
    case: {
      title: "推理（証言と証拠の矛盾を突き、答えを導く）",
      checkArgs: args => { const r = DeduceArgsSchema.safeParse(args); return r.success ? checkDeduce(r.data) : issues(r); },
      start(ctx, raw) {
        const args = DeduceArgsSchema.parse(raw);
        const d: DeduceData = { args, phase: args.statements.some(s => s.contradiction) ? "statements" : "question", cursor: 0, evidence: 0, broken: [], lives: args.lives, message: interpolate(args.intro, ctx.state, { content: ctx.content }), speaker: "" };
        return d;
      },
      input(ctx, raw, input) {
        const d = raw as DeduceData;
        const value = input.type === "custom" ? asRecord(input.value) : {};
        if (input.type === "cancel" || value.quit) return finish(ctx, d.args, "quit", "推理を中断した。");
        const ev = shown(ctx, d);
        const count = d.phase === "question" ? d.args.question!.options.length : d.args.statements.length;
        if (input.type === "up" || input.type === "down") return { data: { ...d, hit: null, cursor: (d.cursor + (input.type === "up" ? -1 : 1) + count) % count } };
        if (input.type === "left" || input.type === "right") return { data: { ...d, evidence: (d.evidence + (input.type === "left" ? -1 : 1) + Math.max(1, ev.length)) % Math.max(1, ev.length) } };
        let next = d;
        if (typeof value.cursor === "number") next = { ...d, cursor: value.cursor, hit: null };
        if (typeof value.evidence === "number") return { data: { ...next, evidence: value.evidence } };
        if (d.phase === "question" && (input.type === "confirm" || typeof value.answer === "string")) next = deduceAct(ctx, next, { answer: typeof value.answer === "string" ? value.answer : d.args.question!.options[next.cursor]!.id });
        else if (value.press) next = deduceAct(ctx, next, { press: true });
        else if (input.type === "confirm" || value.present) next = deduceAct(ctx, next, { present: ev[next.evidence]?.id });
        else if (typeof value.cursor !== "number") return {};
        if (next.message === "solved") return finish(ctx, d.args, "win", `真相にたどり着いた！（${d.args.title}）`);
        if (next.lives <= 0) return finish(ctx, d.args, "lose", "推理は行き詰まった……");
        return { data: next };
      },
      render(host, view) {
        const d = view.data as DeduceData;
        const ctx = { content: view.content, state: view.state };
        host.innerHTML = "";
        backdrop(host);
        const root = h("div", "position:absolute;inset:2.5%;display:grid;grid-template-rows:auto 1fr auto;gap:2%");
        root.appendChild(h("div", "display:flex;justify-content:space-between;color:var(--rpg-accent)", undefined)).append(h("span", "", d.args.title), h("span", "", "◆".repeat(d.lives) + "◇".repeat(Math.max(0, d.args.lives - d.lives))));
        const main = h("div", "padding:.7em 1em;display:flex;flex-direction:column;gap:.3em;overflow:auto", undefined, "rpg-window");
        if (d.phase === "statements") d.args.statements.forEach((s, i) => {
          const b = button(`${s.speaker ? `${s.speaker}「` : ""}${interpolate(s.text, view.state, { content: view.content })}${s.speaker ? "」" : ""}${d.broken.includes(i) ? "　✕崩した" : ""}`, () => view.send({ type: "custom", value: { cursor: i } }), i === d.cursor);
          b.classList.add("wrap"); // statements are sentences: wrap instead of running off the window
          main.appendChild(b);
        });
        else {
          main.appendChild(h("div", "", d.args.question!.prompt));
          d.args.question!.options.forEach((o, i) => { const b = button(o.label, () => view.send({ type: "custom", value: { answer: o.id } }), i === d.cursor); b.classList.add("wrap"); main.appendChild(b); });
        }
        const bottom = h("div", "display:grid;grid-template-columns:1fr 1fr;gap:2%");
        const msg = h("div", "padding:.6em .9em;min-height:5em;white-space:pre-wrap;line-height:1.6;display:flex;gap:.8em;align-items:flex-start", undefined, "rpg-window");
        // the speaker's face: the statement being looked at (or the one that just answered)
        const st = d.phase === "statements" ? d.args.statements[d.cursor] : undefined;
        const faceOf = d.face ?? (st?.portrait ? { portrait: st.portrait, index: st.face } : null);
        const asset = faceOf ? view.content.assets.assets.find(a => a.id === faceOf.portrait) : undefined;
        const url = faceOf ? view.assetUrl(faceOf.portrait) : undefined;
        if (asset && url) {
          const cols = asset.columns ?? 1, rows = asset.rows ?? 1, i = Math.min(faceOf!.index, cols * rows - 1);
          const img = h("div", `flex:0 0 auto;width:4.6em;height:4.6em;border-radius:6px;border:2px solid var(--rpg-edge);background:#0b0d0c url("${url}") no-repeat;background-size:${cols * 100}% ${rows * 100}%;background-position:${cols > 1 ? ((i % cols) / (cols - 1)) * 100 : 0}% ${rows > 1 ? (Math.floor(i / cols) / (rows - 1)) * 100 : 0}%;image-rendering:pixelated`);
          msg.appendChild(img);
        }
        const words = h("div", "flex:1;min-width:0");
        if (d.speaker) words.appendChild(h("div", "color:var(--rpg-accent);font-size:.85em", d.speaker));
        words.appendChild(h("div", "", d.message));
        msg.appendChild(words);
        // the moment a statement breaks (or a wrong guess costs a life)
        if (d.hit) {
          const banner = h("div", `position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);padding:.25em .9em;font-size:2.1em;font-weight:700;letter-spacing:.12em;border-radius:8px;pointer-events:none;animation:rpg-deduce-hit .9s ease-out both;${d.hit === "broken" ? "color:#ffd27a;background:rgba(20,16,8,.85);border:2px solid #ffd27a;text-shadow:0 0 12px rgba(255,190,90,.8)" : "color:#ff8a7a;background:rgba(24,8,8,.85);border:2px solid #ff8a7a"}`, d.hit === "broken" ? "崩れた！" : "崩せない……");
          const style = h("style", "", "@keyframes rpg-deduce-hit{0%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}25%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0}}[data-reduced-motion=true] div{animation:none!important}");
          root.append(style, banner);
        }
        const ev = h("div", "padding:.5em .7em;display:flex;flex-direction:column;gap:.2em;font-size:.82em;overflow:auto;max-height:12em", undefined, "rpg-window");
        ev.appendChild(h("div", "color:var(--rpg-dim)", "証拠（←→で選ぶ）"));
        const list = shown(ctx, d);
        list.forEach((e, i) => { const b = button(e.label, () => view.send({ type: "custom", value: { evidence: i } }), i === d.evidence); if (e.text) b.title = e.text; ev.appendChild(b); });
        // what the chosen evidence says, so the player can reason without opening the notebook
        const chosen = list[d.evidence];
        if (chosen?.text) ev.appendChild(h("div", "margin-top:.3em;padding:.35em .5em;border-left:3px solid var(--rpg-accent);color:var(--rpg-text);white-space:normal;line-height:1.5", `${chosen.label}：${interpolate(chosen.text, view.state, { content: view.content })}`));
        if (d.phase === "statements") {
          const tools = h("div", "display:flex;gap:.4em;margin-top:.3em");
          tools.append(button("つきつける（決定）", () => view.send({ type: "custom", value: { present: true } })), button("問いただす", () => view.send({ type: "custom", value: { press: true } })));
          ev.appendChild(tools);
        }
        bottom.append(msg, ev);
        root.append(main, bottom);
        host.appendChild(root);
      },
    },
  },
});
