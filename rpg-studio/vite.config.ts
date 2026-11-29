import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * Tags every HTML element written in studio JSX with data-src="studio/src/…tsx:line", so the studio's
 * 「コードを探す」 (Alt+click) can show which file and line draws any part of the screen.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- Babel is a transitive dependency of plugin-react; its types are not installed. */
function sourceTags({ types: t }: { types: any }) {
  return {
    visitor: {
      JSXOpeningElement(p: any, state: { filename?: string }) {
        const name = p.node.name;
        if (name.type !== "JSXIdentifier" || !/^[a-z]/.test(name.name)) return;
        if (p.node.attributes.some((a: any) => a.type === "JSXAttribute" && a.name.name === "data-src")) return;
        const file = path.relative(__dirname, state.filename ?? "").split(path.sep).join("/");
        if (!file.startsWith("studio/src/")) return;
        p.node.attributes.push(t.jsxAttribute(t.jsxIdentifier("data-src"), t.stringLiteral(`${file}:${p.node.loc?.start.line ?? 1}`)));
      },
    },
  };
}

/**
 * ファイル版（`vite build --mode file`）: ダブルクリックで開く1つのHTMLにするため、ネット越しに読んでいたもの
 * （書き出し用エンジン・画風の見本・見本作のZIP）を、ビルドのときに中へ入れる。ふだんのビルドでは何も入れない。
 */
function fileBundle(mode: string) {
  const id = "virtual:file-bundle";
  return {
    name: "file-bundle",
    resolveId: (source: string) => (source === id ? `\0${id}` : null),
    load(resolved: string) {
      if (resolved !== `\0${id}`) return null;
      if (mode !== "file") return "export const FILE_MODE = false;\nexport const bundled = null;\n";
      const at = (p: string) => path.resolve(__dirname, p);
      const text = (p: string) => fs.readFileSync(at(p), "utf8");
      const b64 = (p: string) => fs.readFileSync(at(p)).toString("base64");
      const heroesDir = "studio/public/samples/heroes";
      const heroFiles: Record<string, string> = {};
      for (const f of fs.readdirSync(at(heroesDir))) if (f.endsWith(".png")) heroFiles[f] = `data:image/png;base64,${b64(`${heroesDir}/${f}`)}`;
      const bundled = {
        engines: {
          "../runtime/": { "index.html": text("dist/runtime/index.html"), "game.js": text("dist/runtime/game.js") },
          "../play/": { "index.html": text("dist/game/sample-rpg/index.html"), "game.js": text("dist/game/sample-rpg/game.js") },
        },
        heroes: { manifest: JSON.parse(text(`${heroesDir}/heroes.json`)), files: heroFiles },
        showcaseZip: b64("dist/samples/lock-on-the-ripper.zip"),
      };
      return `export const FILE_MODE = true;\nexport const bundled = ${JSON.stringify(bundled)};\n`;
    },
  };
}

export default defineConfig(({ mode }) => ({
  root: path.resolve(__dirname, "studio"),
  base: "./",
  plugins: [react({ babel: { plugins: [sourceTags] } }), fileBundle(mode)],
  resolve: {
    alias: {
      "@rpg/engine": path.resolve(__dirname, "packages/engine/src/index.ts"),
      "@rpg/modules": path.resolve(__dirname, "packages/modules/src/kit.ts"),
      "@rpg/schema": path.resolve(__dirname, "packages/schema/src/index.ts"),
    },
  },
  server: { host: "127.0.0.1", port: 5173, fs: { allow: [path.resolve(__dirname)] } },
  // ファイル版: 素材を全部埋め込み、1つのJSにまとめる（scripts/build-file.mjs が1つのHTMLにする）
  ...(mode === "file" ? { publicDir: false as const } : {}),
  build: mode === "file"
    ? { outDir: path.resolve(__dirname, "dist/file-build"), emptyOutDir: true, assetsInlineLimit: () => true, modulePreload: false, chunkSizeWarningLimit: 40000, rollupOptions: { output: { inlineDynamicImports: true } } }
    : { outDir: path.resolve(__dirname, "dist/studio"), emptyOutDir: true, chunkSizeWarningLimit: 1500 },
}));
