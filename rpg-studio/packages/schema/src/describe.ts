/**
 * データの形の説明（AIに渡す依頼文用）: zod のスキーマから、TypeScript 風の読みやすい形の説明を作る。
 * JSON Schema は効果・条件の定義だけで数十KBになるため、効果（Effect）と条件（Condition）は名前で示し、
 * 一覧は effectForms() / conditionForms() で1行ずつ別に出す。工房の検証と同じ定義から作るので、説明と検証がずれない。
 */
import type { z } from "zod";
import { ConditionSchema, EffectSchema, ExprSchema, IdSchema } from "./formats";

type AnyDef = { type: string; [key: string]: unknown };
const defOf = (s: unknown): AnyDef | undefined => (s as { _zod?: { def?: AnyDef } } | undefined)?._zod?.def;

/** Schemas shown by name instead of being expanded. */
function namedSchemas(): Map<unknown, string> {
  const named = new Map<unknown, string>([[EffectSchema, "Effect"], [ConditionSchema, "Condition"], [ExprSchema, "Expr"], [IdSchema, "ID"]]);
  for (const [schema, name] of [...named]) {
    const def = defOf(schema);
    if (def?.type === "lazy") { try { named.set((def.getter as () => unknown)(), name); } catch { /* not resolvable yet */ } }
  }
  return named;
}

const json = (v: unknown) => { try { return JSON.stringify(v); } catch { return String(v); } };

interface Opts { depth: number; indent: string; named: Map<unknown, string>; expand?: unknown }

function describe(schema: unknown, o: Opts): string {
  if (schema !== o.expand) { const name = o.named.get(schema); if (name) return name; }
  const def = defOf(schema);
  if (!def) return "unknown";
  const inner = (s: unknown, extra: Partial<Opts> = {}) => describe(s, { ...o, expand: undefined, ...extra });
  switch (def.type) {
    case "string": {
      const checks = (def.checks as Array<{ _zod?: { def?: { check?: string; format?: string; maximum?: number; pattern?: RegExp } } }> | undefined) ?? [];
      const max = checks.map(c => c._zod?.def).find(d => d?.check === "max_length")?.maximum;
      return max !== undefined && max <= 8 ? `文字(${max}字まで)` : "文字";
    }
    case "number": case "int": {
      const checks = ((def.checks as Array<{ _zod?: { def?: { check?: string; value?: number; inclusive?: boolean; format?: string } } }> | undefined) ?? []).map(c => c._zod?.def);
      const integer = def.type === "int" || checks.some(d => d?.format === "safeint" || d?.check === "number_format") || (def as { format?: string }).format === "safeint";
      const min = checks.find(d => d?.check === "greater_than")?.value, max = checks.find(d => d?.check === "less_than")?.value;
      const range = min !== undefined || max !== undefined ? `(${min ?? ""}〜${max ?? ""})` : "";
      return `${integer ? "整数" : "数"}${range}`;
    }
    case "boolean": return "true|false";
    case "literal": return ((def.values as unknown[]) ?? []).map(json).join("|");
    case "enum": return Object.values((def.entries as Record<string, unknown>) ?? {}).map(json).join("|");
    case "optional": case "nullable": case "readonly": case "nonoptional": case "catch": case "prefault": return inner(def.innerType, { expand: undefined });
    case "default": return inner(def.innerType);
    case "lazy": { let target: unknown; try { target = (def.getter as () => unknown)(); } catch { return "…"; } return describe(target, { ...o, expand: o.expand === schema ? target : o.expand }); }
    case "pipe": return inner(def.in);
    case "array": return `${wrap(inner(def.element))}[]`;
    case "tuple": return `[${((def.items as unknown[]) ?? []).map(i => inner(i)).join(", ")}]`;
    case "record": return `{ [${inner(def.keyType)}]: ${inner(def.valueType)} }`;
    case "union": {
      const options = (def.options as unknown[]) ?? [];
      const parts = options.map(opt => inner(opt));
      return parts.join(" | ");
    }
    case "intersection": return `${inner(def.left)} & ${inner(def.right)}`;
    case "object": {
      const shape = (def.shape as Record<string, unknown>) ?? {};
      const keys = Object.keys(shape);
      if (!keys.length) return "{}";
      if (o.depth <= 0) return "{ … }";
      const next = `${o.indent}  `;
      const lines = keys.map(k => {
        const field = shape[k];
        const fdef = defOf(field);
        const optional = fdef?.type === "optional" || fdef?.type === "default";
        let dflt = "";
        if (fdef?.type === "default") { try { const v = typeof fdef.defaultValue === "function" ? (fdef.defaultValue as () => unknown)() : fdef.defaultValue; const s = json(v); if (s && s.length <= 24 && s !== "[]" && s !== "{}" && s !== "\"\"") dflt = ` = ${s}`; } catch { /* ignore */ } }
        return `${next}${k}${optional ? "?" : ""}: ${describe(field, { ...o, depth: o.depth - 1, indent: next, expand: undefined })}${dflt}`;
      });
      return `{\n${lines.join("\n")}\n${o.indent}}`;
    }
    case "unknown": case "any": return "なんでも";
    case "null": return "null";
    case "custom": return "（独自）";
    default: return def.type;
  }
}
const wrap = (s: string) => (s.includes("|") && !s.startsWith("{") ? `(${s})` : s);

/** A readable description of a schema's shape (fields, which are optional "?", defaults, enums). */
export function describeSchema(schema: z.ZodType | unknown, depth = 4): string {
  return describe(schema, { depth, indent: "", named: namedSchemas(), expand: schema });
}

/** One line per kind of effect: `{ type: "giveItem", item: ID, count?: 整数 }`. */
export function effectForms(): string[] { return unionLines(EffectSchema); }
/** One line per form of condition. */
export function conditionLines(): string[] { return unionLines(ConditionSchema); }
/** One line per form of numeric expression (Expr). */
export function exprLines(): string[] { return unionLines(ExprSchema); }

function unionLines(schema: unknown): string[] {
  let def = defOf(schema);
  if (def?.type === "lazy") def = defOf((def.getter as () => unknown)());
  const options = (def?.options as unknown[]) ?? [];
  const named = namedSchemas();
  return options.map(opt => describe(opt, { depth: 2, indent: "", named, expand: opt }).replace(/\n\s*/g, " ").replace(/\{ /g, "{ ").replace(/ \}/g, " }"));
}
